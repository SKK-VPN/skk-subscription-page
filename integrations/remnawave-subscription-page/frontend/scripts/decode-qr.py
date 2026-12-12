import re
import sys
import xml.etree.ElementTree as ET

import zxingcpp
from PIL import Image, ImageDraw


expected = b"https://info.netroute.cc/synthetic-link-123"
root = ET.fromstring(sys.stdin.buffer.read())
view_box = root.attrib["viewBox"].split()
width, height = (int(value) for value in view_box[2:])
scale = 4
image = Image.new("RGB", (width * scale, height * scale), "white")
draw = ImageDraw.Draw(image)
path = root.find("{http://www.w3.org/2000/svg}path")
if path is None:
    raise SystemExit("QR SVG is missing its module path")

modules = re.findall(r"M(\d+),(\d+)h(\d+)v(\d+)h-", path.attrib["d"])
if not modules:
    raise SystemExit("QR SVG module path was not recognized")

for x, y, module_width, module_height in modules:
    x, y = int(x) * scale, int(y) * scale
    module_width, module_height = int(module_width) * scale, int(module_height) * scale
    draw.rectangle((x, y, x + module_width - 1, y + module_height - 1), fill=path.attrib["fill"])

decoded = zxingcpp.read_barcode(image)
if decoded is None or decoded.bytes != expected:
    actual = decoded.bytes if decoded else None
    raise SystemExit(f"QR payload mismatch: got {actual!r}, expected {expected!r}")

print(f"QR decodes byte-for-byte: {decoded.bytes.decode('utf-8')}")
