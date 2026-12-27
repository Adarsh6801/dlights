/** Shown once the owner's name is filled in on the admin panel. */
export default function Owner({ shop }) {
  if (!shop?.ownerName) return null;
  const wa = shop.whatsapp?.replace(/\D/g, '');
  return (
    <div className={`owner ${shop.ownerPhoto ? '' : 'plain'}`}>
      {shop.ownerPhoto && <img src={shop.ownerPhoto} alt={shop.ownerName} loading="lazy" />}
      <div>
        <h2>{shop.ownerName}</h2>
        {shop.ownerRole && <p className="role">{shop.ownerRole}</p>}
        {shop.ownerAbout && <p className="about">{shop.ownerAbout}</p>}
        <div className="row">
          {shop.phone && <a className="btn" href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`}>Call {shop.phone}</a>}
          {wa && <a className="btn line" href={`https://wa.me/${wa.length === 10 ? '91' + wa : wa}`}>WhatsApp</a>}
        </div>
      </div>
    </div>
  );
}
