/* Country calling codes for the Help/Contact WhatsApp field.
 * Row: ISO2 | name | dial code | optional national-number length "min-max" (default 6-15 total E.164 cap). */
(function () {
  var RAW = [
    "IN|India|91|10", "US|United States|1|10", "CA|Canada|1|10", "GB|United Kingdom|44|9-10",
    "AE|United Arab Emirates|971|8-9", "SA|Saudi Arabia|966|9", "QA|Qatar|974|8", "KW|Kuwait|965|8",
    "OM|Oman|968|8", "BH|Bahrain|973|8", "SG|Singapore|65|8", "MY|Malaysia|60|9-10",
    "AU|Australia|61|9", "NZ|New Zealand|64|8-10", "PK|Pakistan|92|10", "BD|Bangladesh|880|10",
    "NP|Nepal|977|10", "LK|Sri Lanka|94|9", "BT|Bhutan|975|8", "MV|Maldives|960|7",
    "AF|Afghanistan|93|9", "AL|Albania|355", "DZ|Algeria|213", "AS|American Samoa|1684|7",
    "AD|Andorra|376", "AO|Angola|244|9", "AI|Anguilla|1264|7", "AG|Antigua and Barbuda|1268|7",
    "AR|Argentina|54", "AM|Armenia|374|8", "AW|Aruba|297|7", "AT|Austria|43", "AZ|Azerbaijan|994",
    "BS|Bahamas|1242|7", "BB|Barbados|1246|7", "BY|Belarus|375", "BE|Belgium|32|8-9",
    "BZ|Belize|501|7", "BJ|Benin|229|8", "BM|Bermuda|1441|7", "BO|Bolivia|591|8",
    "BA|Bosnia and Herzegovina|387", "BW|Botswana|267", "BR|Brazil|55|10-11",
    "VG|British Virgin Islands|1284|7", "BN|Brunei|673|7", "BG|Bulgaria|359", "BF|Burkina Faso|226|8",
    "BI|Burundi|257|8", "KH|Cambodia|855", "CM|Cameroon|237|9", "CV|Cape Verde|238|7",
    "KY|Cayman Islands|1345|7", "CF|Central African Republic|236|8", "TD|Chad|235|8", "CL|Chile|56|9",
    "CN|China|86|11", "CO|Colombia|57|10", "KM|Comoros|269|7", "CG|Congo|242", "CD|DR Congo|243|9",
    "CK|Cook Islands|682", "CR|Costa Rica|506|8", "CI|Cote d'Ivoire|225", "HR|Croatia|385",
    "CU|Cuba|53|8", "CY|Cyprus|357|8", "CZ|Czech Republic|420|9", "DK|Denmark|45|8",
    "DJ|Djibouti|253|8", "DM|Dominica|1767|7", "DO|Dominican Republic|1|10", "EC|Ecuador|593",
    "EG|Egypt|20|10", "SV|El Salvador|503|8", "GQ|Equatorial Guinea|240|9", "ER|Eritrea|291|7",
    "EE|Estonia|372", "SZ|Eswatini|268|8", "ET|Ethiopia|251|9", "FJ|Fiji|679|7",
    "FI|Finland|358", "FR|France|33|9", "GF|French Guiana|594|9", "PF|French Polynesia|689|8",
    "GA|Gabon|241", "GM|Gambia|220|7", "GE|Georgia|995|9", "DE|Germany|49|10-11",
    "GH|Ghana|233|9", "GI|Gibraltar|350|8", "GR|Greece|30|10", "GL|Greenland|299|6",
    "GD|Grenada|1473|7", "GP|Guadeloupe|590|9", "GU|Guam|1671|7", "GT|Guatemala|502|8",
    "GN|Guinea|224|9", "GW|Guinea-Bissau|245", "GY|Guyana|592|7", "HT|Haiti|509|8",
    "HN|Honduras|504|8", "HK|Hong Kong|852|8", "HU|Hungary|36|8-9", "IS|Iceland|354|7",
    "ID|Indonesia|62|9-12", "IR|Iran|98|10", "IQ|Iraq|964|10", "IE|Ireland|353|9",
    "IL|Israel|972|9", "IT|Italy|39|9-11", "JM|Jamaica|1876|7", "JP|Japan|81|10",
    "JO|Jordan|962|9", "KE|Kenya|254|9", "KI|Kiribati|686",
    "XK|Kosovo|383", "KG|Kyrgyzstan|996|9", "LA|Laos|856", "LV|Latvia|371|8",
    "LB|Lebanon|961|7-8", "LS|Lesotho|266|8", "LR|Liberia|231", "LY|Libya|218",
    "LI|Liechtenstein|423", "LT|Lithuania|370|8", "LU|Luxembourg|352", "MO|Macao|853|8",
    "MG|Madagascar|261|9", "MW|Malawi|265", "ML|Mali|223|8", "MT|Malta|356|8",
    "MQ|Martinique|596|9", "MR|Mauritania|222|8", "MU|Mauritius|230|8", "MX|Mexico|52|10",
    "MD|Moldova|373|8", "MC|Monaco|377", "MN|Mongolia|976|8", "ME|Montenegro|382",
    "MS|Montserrat|1664|7", "MA|Morocco|212|9", "MZ|Mozambique|258|9", "MM|Myanmar|95",
    "NA|Namibia|264", "NR|Nauru|674", "NL|Netherlands|31|9", "NC|New Caledonia|687|6",
    "NI|Nicaragua|505|8", "NE|Niger|227|8", "NG|Nigeria|234|10", "MK|North Macedonia|389|8",
    "NO|Norway|47|8", "PS|Palestine|970|9", "PA|Panama|507", "PG|Papua New Guinea|675",
    "PY|Paraguay|595|9", "PE|Peru|51|9", "PH|Philippines|63|10", "PL|Poland|48|9",
    "PT|Portugal|351|9", "PR|Puerto Rico|1|10", "RE|Reunion|262|9", "RO|Romania|40|9",
    "RU|Russia|7|10", "KZ|Kazakhstan|7|10", "RW|Rwanda|250|9", "WS|Samoa|685", "SM|San Marino|378",
    "ST|Sao Tome and Principe|239|7", "SN|Senegal|221|9", "RS|Serbia|381", "SC|Seychelles|248|7",
    "SL|Sierra Leone|232|8", "SK|Slovakia|421|9", "SI|Slovenia|386|8", "SB|Solomon Islands|677",
    "SO|Somalia|252", "ZA|South Africa|27|9", "KR|South Korea|82|9-10", "SS|South Sudan|211|9",
    "ES|Spain|34|9", "KN|St Kitts and Nevis|1869|7", "LC|St Lucia|1758|7", "VC|St Vincent|1784|7",
    "SD|Sudan|249|9", "SR|Suriname|597", "SE|Sweden|46|7-9", "CH|Switzerland|41|9",
    "SY|Syria|963", "TW|Taiwan|886|9", "TJ|Tajikistan|992|9", "TZ|Tanzania|255|9",
    "TH|Thailand|66|9", "TL|Timor-Leste|670", "TG|Togo|228|8", "TO|Tonga|676",
    "TT|Trinidad and Tobago|1868|7", "TN|Tunisia|216|8", "TR|Turkey|90|10", "TM|Turkmenistan|993|8",
    "TC|Turks and Caicos|1649|7", "UG|Uganda|256|9", "UA|Ukraine|380|9", "UY|Uruguay|598",
    "VI|US Virgin Islands|1340|7", "UZ|Uzbekistan|998|9", "VU|Vanuatu|678", "VA|Vatican City|379",
    "VE|Venezuela|58|10", "VN|Vietnam|84|9-10", "YE|Yemen|967", "ZM|Zambia|260|9", "ZW|Zimbabwe|263"
  ];

  var MAX_TOTAL = 15;
  var list = RAW.map(function (row) {
    var p = row.split("|");
    var dial = p[2];
    var cap = MAX_TOTAL - dial.length;
    var min = 6;
    var max = cap;
    if (p[3]) {
      var r = p[3].split("-");
      min = parseInt(r[0], 10);
      max = parseInt(r[1] || r[0], 10);
    }
    return { iso: p[0], name: p[1], dial: dial, min: min, max: Math.min(max, cap) };
  });

  var sorted = list.slice().sort(function (a, b) {
    if (a.iso === "IN") return -1;
    if (b.iso === "IN") return 1;
    return a.name.localeCompare(b.name);
  });

  function flag(iso) {
    if (!iso || iso.length !== 2) return "";
    return String.fromCodePoint(0x1f1e6 + iso.charCodeAt(0) - 65, 0x1f1e6 + iso.charCodeAt(1) - 65);
  }

  function byIso(iso) {
    for (var i = 0; i < list.length; i++) if (list[i].iso === iso) return list[i];
    return null;
  }

  /* Longest dial-code match for a "+<digits>" string; ties go to the first (primary) entry. */
  function matchDial(digits) {
    var best = null;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (digits.indexOf(c.dial) === 0 && (!best || c.dial.length > best.dial.length)) best = c;
    }
    return best;
  }

  /* Strip non-digits and leading zeros from the national part. */
  function cleanNational(raw) {
    return String(raw || "").replace(/\D/g, "").replace(/^0+/, "");
  }

  /* Validate national digits for a country; returns { ok, error?, e164? }. */
  function build(country, rawNational) {
    var digits = cleanNational(rawNational);
    if (!digits) return { ok: false, error: "Please enter your WhatsApp number." };
    var min = country.min;
    var max = country.max;
    if (digits.length < min || digits.length > max) {
      var need = min === max ? min + " digits" : min + "–" + max + " digits";
      return { ok: false, error: "Enter a valid " + country.name + " number (" + need + " after +" + country.dial + ")." };
    }
    return { ok: true, national: digits, e164: "+" + country.dial + digits };
  }

  window.BZ_COUNTRIES = { list: list, sorted: sorted, flag: flag, byIso: byIso, matchDial: matchDial, cleanNational: cleanNational, build: build };
})();
