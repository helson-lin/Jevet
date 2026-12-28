// Run npm run icons after editing the native client's SVG master.
import { readFileSync, writeFileSync } from 'node:fs';
import png2icons from 'png2icons';
import sharp from 'sharp';

const svg = readFileSync('app/assets/icons/logo.svg', 'utf8');
const logo = await sharp(Buffer.from(svg)).png().toBuffer();

// The macOS Dock uses an inset 824 pt plate on a 1024 pt canvas.
// Other desktops and the sidebar keep the silhouette on transparent pixels.
const mac = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="plate" x1=".38" y1="0" x2=".7" y2="1">
      <stop stop-color="#fff"/>
      <stop offset=".52" stop-color="#f4f9ff"/>
      <stop offset="1" stop-color="#dae7ff"/>
    </linearGradient>
    <filter id="shade" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="13"/>
    </filter>
    <path id="tile" d="M389 100H635C744 100 798 100 852 142Q882 165 899 200C924 250 924 294 924 389V635C924 744 924 798 882 852Q859 882 824 899C774 924 730 924 635 924H389C280 924 226 924 172 882Q142 859 125 824C100 774 100 730 100 635V389C100 280 100 226 142 172Q165 142 200 125C250 100 294 100 389 100Z"/>
  </defs>
  <use href="#tile" y="12" fill="#102353" opacity=".24" filter="url(#shade)"/>
  <use href="#tile" fill="url(#plate)" stroke="#fff" stroke-width="3"/>
  <g id="bird" transform="translate(167 159) scale(.575)">
    ${svg.slice(svg.indexOf('<defs>'), svg.indexOf('</svg>'))}
  </g>
</svg>`;
const macPng = await sharp(Buffer.from(mac)).png().toBuffer();
const ico = png2icons.createICO(logo, png2icons.BEZIER, 0, false, true);
const icns = png2icons.createICNS(macPng, png2icons.BEZIER, 0);
if (!ico || !icns) throw new Error('Could not encode desktop icons');

writeFileSync('public/logo.svg', svg);
writeFileSync('public/logo.png', logo);
writeFileSync('app/assets/icon-macos.png', macPng);
writeFileSync('src/icon/mac.icon/Assets/foldjay.svg', svg);
writeFileSync('src/icon/mac.icns', icns);
writeFileSync('src/icon/win.ico', ico);
