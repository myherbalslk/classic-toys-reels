// Country list: [ISO code used by flagcdn.com, common English name, extra names for matching]
const COUNTRIES = [
  ['af','Afghanistan'],['al','Albania'],['dz','Algeria'],['ad','Andorra'],['ao','Angola'],
  ['ag','Antigua and Barbuda'],['ar','Argentina'],['am','Armenia'],['au','Australia'],['at','Austria'],
  ['az','Azerbaijan'],['bs','Bahamas'],['bh','Bahrain'],['bd','Bangladesh'],['bb','Barbados'],
  ['by','Belarus'],['be','Belgium'],['bz','Belize'],['bj','Benin'],['bt','Bhutan'],
  ['bo','Bolivia'],['ba','Bosnia and Herzegovina',['Bosnia']],['bw','Botswana'],['br','Brazil'],['bn','Brunei'],
  ['bg','Bulgaria'],['bf','Burkina Faso'],['bi','Burundi'],['cv','Cape Verde',['Cabo Verde']],['kh','Cambodia'],
  ['cm','Cameroon'],['ca','Canada'],['cf','Central African Republic'],['td','Chad'],['cl','Chile'],
  ['cn','China'],['co','Colombia'],['km','Comoros'],['cg','Congo',['Republic of the Congo']],['cd','DR Congo',['Democratic Republic of the Congo','DRC']],
  ['cr','Costa Rica'],['ci','Ivory Coast',["Cote d'Ivoire","Côte d'Ivoire"]],['hr','Croatia'],['cu','Cuba'],['cy','Cyprus'],
  ['cz','Czechia',['Czech Republic']],['dk','Denmark'],['dj','Djibouti'],['dm','Dominica'],['do','Dominican Republic'],
  ['ec','Ecuador'],['eg','Egypt'],['sv','El Salvador'],['gq','Equatorial Guinea'],['er','Eritrea'],
  ['ee','Estonia'],['sz','Eswatini',['Swaziland']],['et','Ethiopia'],['fj','Fiji'],['fi','Finland'],
  ['fr','France'],['ga','Gabon'],['gm','Gambia'],['ge','Georgia'],['de','Germany'],
  ['gh','Ghana'],['gr','Greece'],['gd','Grenada'],['gt','Guatemala'],['gn','Guinea'],
  ['gw','Guinea-Bissau'],['gy','Guyana'],['ht','Haiti'],['hn','Honduras'],['hk','Hong Kong'],
  ['hu','Hungary'],['is','Iceland'],['in','India'],['id','Indonesia'],['ir','Iran'],
  ['iq','Iraq'],['ie','Ireland'],['il','Israel'],['it','Italy'],['jm','Jamaica'],
  ['jp','Japan'],['jo','Jordan'],['kz','Kazakhstan'],['ke','Kenya'],['ki','Kiribati'],
  ['kw','Kuwait'],['kg','Kyrgyzstan'],['la','Laos'],['lv','Latvia'],['lb','Lebanon'],
  ['ls','Lesotho'],['lr','Liberia'],['ly','Libya'],['li','Liechtenstein'],['lt','Lithuania'],
  ['lu','Luxembourg'],['mo','Macau',['Macao']],['mg','Madagascar'],['mw','Malawi'],['my','Malaysia'],
  ['mv','Maldives'],['ml','Mali'],['mt','Malta'],['mh','Marshall Islands'],['mr','Mauritania'],
  ['mu','Mauritius'],['mx','Mexico'],['fm','Micronesia'],['md','Moldova'],['mc','Monaco'],
  ['mn','Mongolia'],['me','Montenegro'],['ma','Morocco'],['mz','Mozambique'],['mm','Myanmar',['Burma']],
  ['na','Namibia'],['nr','Nauru'],['np','Nepal'],['nl','Netherlands',['Holland']],['nz','New Zealand'],
  ['ni','Nicaragua'],['ne','Niger'],['ng','Nigeria'],['kp','North Korea'],['mk','North Macedonia',['Macedonia']],
  ['no','Norway'],['om','Oman'],['pk','Pakistan'],['pw','Palau'],['ps','Palestine'],
  ['pa','Panama'],['pg','Papua New Guinea'],['py','Paraguay'],['pe','Peru'],['ph','Philippines'],
  ['pl','Poland'],['pt','Portugal'],['pr','Puerto Rico'],['qa','Qatar'],['ro','Romania'],
  ['ru','Russia'],['rw','Rwanda'],['kn','Saint Kitts and Nevis'],['lc','Saint Lucia'],['vc','Saint Vincent and the Grenadines'],
  ['ws','Samoa'],['sm','San Marino'],['st','Sao Tome and Principe'],['sa','Saudi Arabia'],['sn','Senegal'],
  ['rs','Serbia'],['sc','Seychelles'],['sl','Sierra Leone'],['sg','Singapore'],['sk','Slovakia'],
  ['si','Slovenia'],['sb','Solomon Islands'],['so','Somalia'],['za','South Africa'],['kr','South Korea',['Korea']],
  ['ss','South Sudan'],['es','Spain'],['lk','Sri Lanka'],['sd','Sudan'],['sr','Suriname'],
  ['se','Sweden'],['ch','Switzerland'],['sy','Syria'],['tw','Taiwan'],['tj','Tajikistan'],
  ['tz','Tanzania'],['th','Thailand'],['tl','Timor-Leste',['East Timor']],['tg','Togo'],['to','Tonga'],
  ['tt','Trinidad and Tobago'],['tn','Tunisia'],['tr','Turkey',['Türkiye','Turkiye']],['tm','Turkmenistan'],['tv','Tuvalu'],
  ['ug','Uganda'],['ua','Ukraine'],['ae','UAE',['United Arab Emirates']],['gb','UK',['United Kingdom','Britain','Great Britain']],
  ['gb-eng','England'],['gb-sct','Scotland'],['gb-wls','Wales'],['gb-nir','Northern Ireland'],
  ['us','USA',['United States','United States of America','America','US']],['uy','Uruguay'],['uz','Uzbekistan'],['vu','Vanuatu'],
  ['va','Vatican City',['Vatican']],['ve','Venezuela'],['vn','Vietnam',['Viet Nam']],['ye','Yemen'],['zm','Zambia'],['zw','Zimbabwe']
];

function findCountry(text) {
  if (!text) return null;
  const t = text.trim().toLowerCase();
  for (const [code, name, alts] of COUNTRIES) {
    if (code === t || name.toLowerCase() === t) return code;
    if (alts && alts.some(a => a.toLowerCase() === t)) return code;
  }
  return null;
}
function countryName(code) {
  const c = COUNTRIES.find(c => c[0] === code);
  return c ? c[1] : code.toUpperCase();
}
