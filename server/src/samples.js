// Starting examples only. Real names, prices and stock are set in the admin panel.
const multi = ['#ff3d4d', '#ffc02e', '#2fd673', '#3f8cff', '#ff5fb0'];
const warm = ['#ffc861'];
const p = (slug, name, category, colours, prices, stock, specs, description, featured = false) => {
  const [buyPrice, rentPerDay, deposit] = prices;
  const [saleStock, rentStock] = stock;
  return { slug, name, category, colours, buyPrice, rentPerDay, deposit, saleStock, rentStock, description, featured, image: `/renders/${slug}.webp`, specs: specs.map(([label, value]) => ({ label, value })) };
};

export const sampleProducts = [
  p('mala-bulb-multicolour', 'Mala bulb string, multicolour', 'mala', multi, [1450, 120, 500], [12, 40], [['Length', '15 m'], ['Bulbs', '50'], ['Holder', 'B22']], 'Big round coloured bulbs on a heavy cable. Hang them across a yard, a lane or the front of a house.', true),
  p('mala-bulb-warm', 'Mala bulb string, warm white', 'mala', warm, [1550, 130, 500], [10, 30], [['Length', '15 m'], ['Bulbs', '50'], ['Holder', 'B22']], 'The same heavy string with warm white bulbs, for receptions and dinners outdoors.', true),
  p('serial-set-multicolour', 'Serial set, multicolour', 'serial', multi, [280, 30, 100], [60, 100], [['Length', '10 m'], ['Lamps', '100'], ['Patterns', '8']], 'Small blinking lamps with a pattern controller. Made for eaves, railings and trees.', true),
  p('serial-set-warm', 'Serial set, warm white', 'serial', warm, [300, 30, 100], [50, 100], [['Length', '10 m'], ['Lamps', '100'], ['Patterns', '8']], 'Fine warm lamps for curtains of light, stage backdrops and pillars.'),
  p('serial-curtain-blue', 'Serial curtain, blue', 'serial', ['#3f8cff', '#8fc4ff'], [850, 80, 250], [15, 24], [['Width', '3 m'], ['Drop', '3 m'], ['Lamps', '300']], 'A ready-made curtain of hanging strings. Covers a doorway or a stage back in one piece.'),
  p('mh-lamp-400w', 'MH lamp, 400 W', 'mh', ['#dcecff'], [3800, 350, 1500], [4, 12], [['Power', '400 W'], ['Light', 'Cool white'], ['Includes', 'Fitting and choke']], 'A metal halide floodlight that lights a full yard. Give it a few minutes to reach full brightness.', true),
  p('mh-lamp-1000w', 'MH lamp, 1000 W', 'mh', ['#eef5ff'], [null, 700, 3000], [0, 6], [['Power', '1000 W'], ['Light', 'Cool white'], ['Includes', 'Fitting and choke']], 'For grounds, stages and processions. Rental only.'),
  p('mh-bulb-400w', 'MH replacement bulb, 400 W', 'mh', ['#dcecff'], [650, null, 0], [20, 0], [['Power', '400 W'], ['Base', 'E40']], 'Replacement bulb for a 400 W fitting. Sold only.'),
  p('extension-cable-20m', 'Extension cable, 20 m', 'accessory', ['#ff8a2b'], [900, 60, 300], [8, 20], [['Length', '20 m'], ['Sockets', '3']], 'Heavy cable on a reel, to take power out to the yard.'),
  p('led-bulb-9w', 'LED bulb, 9 W', 'electronics', warm, [110, null, 0], [80, 0], [['Power', '9 W'], ['Base', 'B22'], ['Light', 'Cool white']], 'An everyday LED bulb for rooms, porches and shops.', true),
  p('extension-board-4', 'Extension board, 4 sockets', 'electronics', warm, [420, null, 0], [25, 0], [['Sockets', '4, each with a switch'], ['Cable', '3 m']], 'Four switched sockets on one board, for the desk, kitchen or stall.'),
];
