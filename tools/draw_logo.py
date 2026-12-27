# Draws the logo files in web/images/: three QR squares and a green tick. Needs Chrome and: pip install playwright
import os
from playwright.sync_api import sync_playwright
images = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/images/')
marks = ''.join(f'<path fill="#fff" fill-rule="evenodd" d="M{x} {y}h4v4h-4zm1 1v2h2v-2z"/>' for x, y in ((3, 3), (9, 3), (3, 9))) + '<path fill="none" stroke="#22c55e" stroke-width="1.3" d="M9.2 10.7 10.65 12.15 13 9.8"/>'
svg = lambda inside: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">{inside}</svg>'
logo = svg('<rect width="16" height="16" rx="3.5" fill="#18181c"/>' + marks)
# phones cut icons into circles and other shapes: no corners of its own, everything important inside the inner 80 percent
phone = svg(f'<rect width="16" height="16" fill="#18181c"/><g transform="translate(8 8) scale(.88) translate(-8 -8)">{marks}</g>')
open(images + 'logo.svg', 'w', newline='\n').write(logo + '\n')
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    for name, picture, size in (('logo-192.png', logo, 192), ('logo-512.png', logo, 512), ('logo-phone.png', phone, 512)):
        g = b.new_page(viewport={'width': size, 'height': size}); g.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{size}px}}</style>{picture}'); g.screenshot(path=images + name, omit_background=picture is logo)
    b.close()
