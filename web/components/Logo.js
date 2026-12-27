/** The logo's lettering says D Lights. A shop renamed in the settings gets the symbol with its own name beside it. */
export default function Logo({ name, white = false }) {
  const tone = white ? '-white' : '';
  if (/^d\s*lights$/i.test(name.trim())) return <img className="logo" src={`/logo${tone}.svg`} alt={name} width={154} height={34} />;
  return <span className="logo-name"><img src={`/mark${tone}.svg`} alt="" width={34} height={34} />{name}</span>;
}
