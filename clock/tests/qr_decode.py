"""Round-trip synthetic URLs through TimeQR and the separate ZBar decoder.

Run from any directory with Python 3, Node.js, and libzbar installed.
The application itself does not depend on Python or ZBar.
"""
import ctypes as c
from ctypes.util import find_library
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://example.org/"
CASES = [
    "https://clock.masaaki.ai/",
    "https://example.org/event?track=17&show=day%201#schedule",
    "https://example.org/時計/夜空?言葉=こんにちは🌏",
    "https://例え.テスト/一月一日",
    "https://example.org/%E6%99%82%E8%A8%88?a=%26&b=1#time",
] + [BASE + "x" * (size - len(BASE)) for size in (64, 128, 180, 181, 256, 511, 512)]


def grayscale(matrix, scale=5, border=4):
    """Render black modules with a white quiet zone, independently of the UI."""
    width = (len(matrix) + 2 * border) * scale
    margin = b"\xff" * (border * scale)
    blank = b"\xff" * (border * scale * width)
    pixels = bytearray(blank)
    for row in matrix:
        modules = b"".join((b"\x00" if cell else b"\xff") * scale for cell in row)
        pixels.extend((margin + modules + margin) * scale)
    pixels.extend(blank)
    return width, bytes(pixels)


def decode_gray(width, height, pixels):
    """Return the single decoded QR payload as bytes."""
    if len(pixels) != width * height:
        raise ValueError("Incorrect grayscale image size")
    lib = c.CDLL(find_library("zbar") or "libzbar.so.0")
    ptr = c.c_void_p

    def fn(name, result, *args):
        func = getattr(lib, "zbar_" + name)
        func.restype = result
        func.argtypes = args
        return func

    scanner = fn("image_scanner_create", ptr)()
    image = fn("image_create", ptr)()
    try:
        fn("image_set_format", None, ptr, c.c_ulong)(image, int.from_bytes(b"Y800", "little"))
        fn("image_set_size", None, ptr, c.c_uint, c.c_uint)(image, width, height)
        fn("image_set_data", None, ptr, ptr, c.c_ulong, ptr)(image, pixels, len(pixels), None)
        count = fn("scan_image", c.c_int, ptr, ptr)(scanner, image)
        if count != 1:
            raise AssertionError(f"Expected 1 symbol, decoded {count}")
        symbol = fn("image_first_symbol", ptr, ptr)(image)
        # ZBAR_QRCODE is 64.
        if fn("symbol_get_type", c.c_int, ptr)(symbol) != 64:
            raise AssertionError("The symbol is not a QR code")
        size = fn("symbol_get_data_length", c.c_uint, ptr)(symbol)
        return c.string_at(fn("symbol_get_data", ptr, ptr)(symbol), size)
    finally:
        fn("image_destroy", None, ptr)(image)
        fn("image_scanner_destroy", None, ptr)(scanner)


def decode_matrix(matrix, scale=5):
    width, pixels = grayscale(matrix, scale)
    return decode_gray(width, width, pixels)


# Centers measured in module units from the top-left edge, excluding the
# four-module quiet zone. Only v6 has the logo layout used by this artwork.
LOGO_CIRCLES = ((20.5, 16.75, 3.4), (16.625, 23.75, 2.8), (24.375, 23.75, 2.8))


def blank_logos(matrix, scale, circles=LOGO_CIRCLES):
    """Rasterize the three circular white backings without any brand assets."""
    if len(matrix) != 41:
        raise ValueError("Logo mockup is valid only at 41 modules")
    width, raw = grayscale(matrix, scale)
    pixels = bytearray(raw)
    for x, y, r in circles:
        cx, cy, radius = (x + 4) * scale, (y + 4) * scale, r * scale
        for py in range(int(cy - radius), int(cy + radius) + 1):
            for px in range(int(cx - radius), int(cx + radius) + 1):
                if (px + 0.5 - cx)**2 + (py + 0.5 - cy)**2 <= radius**2:
                    pixels[py * width + px] = 255
    return width, bytes(pixels)


def run_js(program, cases):
    proc = subprocess.run(
        ["node", "-e", """'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
require('./qr.js');
const qr = globalThis.TimeQR;
const cases = JSON.parse(fs.readFileSync(0, 'utf8'));
""" + program], cwd=ROOT, input=json.dumps(cases), capture_output=True,
        text=True, timeout=20,
    )
    if proc.returncode:
        raise AssertionError(proc.stderr)
    return proc.stdout


class TimeQRTests(unittest.TestCase):
    def test_independent_decoder(self):
        matrices = json.loads(run_js(
            "process.stdout.write(JSON.stringify(cases.map(text => qr.encode(text))));",
            CASES,
        ))
        self.assertEqual(len(matrices), len(CASES))
        for text, matrix in zip(CASES, matrices):
            with self.subTest(size=len(text.encode()), prefix=text[:35]):
                side = len(matrix)
                self.assertIn(side, range(21, 178, 4))
                self.assertTrue(all(len(row) == side for row in matrix))
                self.assertTrue(all(type(cell) is bool for row in matrix for cell in row))
                for scale in (3, 5):
                    self.assertEqual(decode_matrix(matrix, scale), text.encode("utf-8"))

    def test_art_round_trip(self):
        cases = CASES + [BASE + "x" * (size - len(BASE)) for size in (58, 59)]
        matrices = json.loads(run_js(
            "process.stdout.write(JSON.stringify(cases.map(text => qr.art(text))));",
            cases,
        ))
        self.assertEqual(len(matrices), len(cases))
        for text, matrix in zip(cases, matrices):
            with self.subTest(size=len(text.encode()), prefix=text[:35]):
                n = len(matrix)
                self.assertIn(n, range(41, 178, 4))
                self.assertTrue(all(len(row) == n for row in matrix))
                self.assertTrue(all(type(cell) is bool for row in matrix for cell in row))
                # Unmask the upper two format bits from row 8. Level H is 10.
                level = (int(matrix[8][0]) << 1 | int(matrix[8][1])) ^ (0x5412 >> 13)
                self.assertEqual(level, 0b10)
                if text.isascii():
                    self.assertEqual(n == 41, len(text) <= 58)
                self.assertEqual(decode_matrix(matrix, 4), text.encode("utf-8"))

    def test_art_three_logo_backings_at_v6(self):
        cases = [
            "https://clock.masaaki.ai/",
            "https://example.org/event?track=17&show=day%201#schedule",
            "https://example.org/時計/夜空?言葉=こんにちは🌏",
            "https://例え.テスト/一月一日",
            "https://example.org/%E6%99%82%E8%A8%88?a=%26&b=1#time",
            "https://example.org/時計🌏",
        ] + [BASE + "z" * (size - len(BASE)) for size in (31, 46, 58)]
        matrices = json.loads(run_js(
            "process.stdout.write(JSON.stringify(cases.map(text => qr.art(text))));",
            cases,
        ))
        self.assertEqual(len(matrices), len(cases))
        for text, matrix in zip(cases, matrices):
            if len(text.encode("utf-8")) > 58:
                self.assertGreater(len(matrix), 41)
                with self.assertRaises(ValueError):
                    blank_logos(matrix, 5)
                continue
            self.assertEqual(len(matrix), 41)
            for scale in (3, 5, 8):
                with self.subTest(size=len(text.encode()), scale=scale):
                    width, pixels = blank_logos(matrix, scale)
                    self.assertEqual(decode_gray(width, width, pixels), text.encode("utf-8"))

    def test_art_limits_and_compatibility(self):
        run_js("""
const text = 'https://clock.masaaki.ai/';
assert.equal(qr.encode(text).length, 25);
assert.equal(qr.art(text).length, 41);
assert.throws(() => qr.art(''), TypeError);
assert.throws(() => qr.art('a'.repeat(513)), RangeError);
assert.throws(() => qr.art('時'.repeat(171)), RangeError);
assert.throws(() => qr.art(String.fromCharCode(0xd800)), TypeError);
""", [])

    def test_invalid_text_and_byte_limits(self):
        run_js("""
assert.equal(qr.MAX_BYTES, 512);
for (const invalid of [null, undefined, 5, {}, [], '']) {
    assert.throws(() => qr.encode(invalid), TypeError);
}
assert.throws(() => qr.encode('a'.repeat(513)), RangeError);
assert.throws(() => qr.encode('時'.repeat(171)), RangeError);
assert.throws(() => qr.encode(String.fromCharCode(0xd800)), TypeError);
assert.throws(() => qr.encode(String.fromCharCode(0xdfff)), TypeError);
assert.deepEqual(qr.encode(cases[0]), qr.encode(cases[0]));
assert.equal(globalThis.qrcodegen, undefined);
""", [CASES[0]])


if __name__ == "__main__":
    unittest.main(verbosity=2)
