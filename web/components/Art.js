// A product's own photo, or the stock photo of its kind until one is uploaded.
const STOCK = { mala: 'mala-bulb-warm', serial: 'serial-set-warm', mh: 'mh-lamp-400w', accessory: 'extension-cable-20m', led: 'led-bulb-9w', electronics: 'extension-board-4' };
export const stock = (kind) => `/renders/${STOCK[kind] || STOCK.electronics}.webp`;

export default function Art({ drawing, image, name = '', eager }) {
  return <img className="art" src={image || stock(drawing)} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}
