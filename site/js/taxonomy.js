// The words IskoMatch uses for students and scholarships: year levels, course fields,
// provinces and regions, special groups and the four result groups.
// The page, the eligibility check, the data checker (tools/build-data.mjs) and the tests
// all read these lists, so a value means the same thing everywhere.

/**
 * Fixed lists and their labels.
 */
export class Taxonomy {
  /**
   * The student's level when they apply. "grade-12" is a graduating senior high school
   * student, that is, an incoming college freshman.
   */
  static YEAR_LEVELS = [
    {id: "grade-12", label: "Grade 12 (incoming freshman)", short: "incoming freshmen"},
    {id: "1st", label: "1st year college", short: "1st-year students"},
    {id: "2nd", label: "2nd year college", short: "2nd-year students"},
    {id: "3rd", label: "3rd year college", short: "3rd-year students"},
    {id: "4th", label: "4th year college", short: "4th-year students"},
    {id: "5th", label: "5th year college", short: "5th-year students"},
  ];

  /**
   * The level a student reaches next school year.
   */
  static NEXT_YEAR = {
    "grade-12": "1st",
    "1st": "2nd",
    "2nd": "3rd",
    "3rd": "4th",
    "4th": "5th",
    "5th": null,
  };

  static SCHOOL_TYPES = [
    {id: "public", label: "Public (state or local university or college)"},
    {id: "private", label: "Private"},
    {id: "undecided", label: "Not enrolled yet"},
  ];

  static FIELDS = [
    {id: "it-computing", label: "IT and computer science"},
    {id: "engineering", label: "Engineering"},
    {id: "natural-sciences-math", label: "Natural sciences and math"},
    {id: "agriculture-fisheries-forestry", label: "Agriculture, fisheries and forestry"},
    {id: "education", label: "Education (teaching)"},
    {id: "health-nursing", label: "Health and nursing"},
    {id: "business-accountancy", label: "Business and accountancy"},
    {id: "arts-humanities-communication", label: "Arts, humanities and communication"},
    {id: "social-sciences", label: "Social sciences"},
    {id: "maritime", label: "Maritime"},
    {id: "architecture-design", label: "Architecture and design"},
    {id: "other", label: "Other"},
  ];

  static REGIONS = [
    {id: "NCR", label: "Metro Manila (NCR)"},
    {id: "CAR", label: "Cordillera (CAR)"},
    {id: "I", label: "Ilocos Region (Region I)"},
    {id: "II", label: "Cagayan Valley (Region II)"},
    {id: "III", label: "Central Luzon (Region III)"},
    {id: "IV-A", label: "CALABARZON (Region IV-A)"},
    {id: "MIMAROPA", label: "MIMAROPA"},
    {id: "V", label: "Bicol Region (Region V)"},
    {id: "VI", label: "Western Visayas (Region VI)"},
    {id: "NIR", label: "Negros Island Region (NIR)"},
    {id: "VII", label: "Central Visayas (Region VII)"},
    {id: "VIII", label: "Eastern Visayas (Region VIII)"},
    {id: "IX", label: "Zamboanga Peninsula (Region IX)"},
    {id: "X", label: "Northern Mindanao (Region X)"},
    {id: "XI", label: "Davao Region (Region XI)"},
    {id: "XII", label: "SOCCSKSARGEN (Region XII)"},
    {id: "XIII", label: "Caraga (Region XIII)"},
    {id: "BARMM", label: "Bangsamoro (BARMM)"},
  ];

  /**
   * Provinces, and Metro Manila, with their region. Sulu has no region here: a 2024
   * Supreme Court ruling took it out of BARMM, so region-only rules ask the student to
   * check instead of guessing.
   */
  static PROVINCES = [
    {id: "Metro Manila", region: "NCR"},
    {id: "Abra", region: "CAR"}, {id: "Apayao", region: "CAR"}, {id: "Benguet", region: "CAR"},
    {id: "Ifugao", region: "CAR"}, {id: "Kalinga", region: "CAR"}, {id: "Mountain Province", region: "CAR"},
    {id: "Ilocos Norte", region: "I"}, {id: "Ilocos Sur", region: "I"}, {id: "La Union", region: "I"},
    {id: "Pangasinan", region: "I"},
    {id: "Batanes", region: "II"}, {id: "Cagayan", region: "II"}, {id: "Isabela", region: "II"},
    {id: "Nueva Vizcaya", region: "II"}, {id: "Quirino", region: "II"},
    {id: "Aurora", region: "III"}, {id: "Bataan", region: "III"}, {id: "Bulacan", region: "III"},
    {id: "Nueva Ecija", region: "III"}, {id: "Pampanga", region: "III"}, {id: "Tarlac", region: "III"},
    {id: "Zambales", region: "III"},
    {id: "Batangas", region: "IV-A"}, {id: "Cavite", region: "IV-A"}, {id: "Laguna", region: "IV-A"},
    {id: "Quezon", region: "IV-A"}, {id: "Rizal", region: "IV-A"},
    {id: "Marinduque", region: "MIMAROPA"}, {id: "Occidental Mindoro", region: "MIMAROPA"},
    {id: "Oriental Mindoro", region: "MIMAROPA"}, {id: "Palawan", region: "MIMAROPA"},
    {id: "Romblon", region: "MIMAROPA"},
    {id: "Albay", region: "V"}, {id: "Camarines Norte", region: "V"}, {id: "Camarines Sur", region: "V"},
    {id: "Catanduanes", region: "V"}, {id: "Masbate", region: "V"}, {id: "Sorsogon", region: "V"},
    {id: "Aklan", region: "VI"}, {id: "Antique", region: "VI"}, {id: "Capiz", region: "VI"},
    {id: "Guimaras", region: "VI"}, {id: "Iloilo", region: "VI"},
    {id: "Negros Occidental", region: "NIR"}, {id: "Negros Oriental", region: "NIR"},
    {id: "Siquijor", region: "NIR"},
    {id: "Bohol", region: "VII"}, {id: "Cebu", region: "VII"},
    {id: "Biliran", region: "VIII"}, {id: "Eastern Samar", region: "VIII"}, {id: "Leyte", region: "VIII"},
    {id: "Northern Samar", region: "VIII"}, {id: "Samar", region: "VIII"}, {id: "Southern Leyte", region: "VIII"},
    {id: "Zamboanga del Norte", region: "IX"}, {id: "Zamboanga del Sur", region: "IX"},
    {id: "Zamboanga Sibugay", region: "IX"},
    {id: "Bukidnon", region: "X"}, {id: "Camiguin", region: "X"}, {id: "Lanao del Norte", region: "X"},
    {id: "Misamis Occidental", region: "X"}, {id: "Misamis Oriental", region: "X"},
    {id: "Davao de Oro", region: "XI"}, {id: "Davao del Norte", region: "XI"}, {id: "Davao del Sur", region: "XI"},
    {id: "Davao Occidental", region: "XI"}, {id: "Davao Oriental", region: "XI"},
    {id: "Cotabato", region: "XII"}, {id: "Sarangani", region: "XII"}, {id: "South Cotabato", region: "XII"},
    {id: "Sultan Kudarat", region: "XII"},
    {id: "Agusan del Norte", region: "XIII"}, {id: "Agusan del Sur", region: "XIII"},
    {id: "Dinagat Islands", region: "XIII"}, {id: "Surigao del Norte", region: "XIII"},
    {id: "Surigao del Sur", region: "XIII"},
    {id: "Basilan", region: "BARMM"}, {id: "Lanao del Sur", region: "BARMM"},
    {id: "Maguindanao del Norte", region: "BARMM"}, {id: "Maguindanao del Sur", region: "BARMM"},
    {id: "Tawi-Tawi", region: "BARMM"}, {id: "Sulu", region: null},
  ];

  static STUDY_PLACES = [
    {id: "philippines", label: "In the Philippines"},
    {id: "abroad", label: "Abroad"},
    {id: "both", label: "Either"},
  ];

  static CITIZENSHIPS = [
    {id: "filipino", label: "Filipino"},
    {id: "dual", label: "Filipino and another citizenship"},
    {id: "other", label: "Not Filipino"},
  ];

  /**
   * Groups some programs are only for, or put first.
   */
  static GROUPS = [
    {id: "pwd", label: "Person with disability (PWD)", short: "students with disabilities"},
    {id: "indigenous", label: "Member of an Indigenous Peoples community", short: "Indigenous Peoples"},
    {id: "4ps", label: "Family is a 4Ps beneficiary", short: "4Ps families"},
    {id: "solo-parent-child", label: "Child of a solo parent", short: "children of solo parents"},
    {id: "ofw-dependent", label: "Child or dependent of an OFW", short: "OFW dependents"},
    {id: "farmer-fisher-dependent", label: "Child of a farmer or fisherfolk", short: "children of farmers and fisherfolk"},
  ];

  static STRENGTHS = [
    {id: "academics", label: "Academics"},
    {id: "leadership", label: "Leadership"},
    {id: "sports", label: "Sports"},
    {id: "arts", label: "Arts"},
  ];

  static PROVIDER_TYPES = [
    {id: "national-government", label: "National government"},
    {id: "local-government", label: "Local government"},
    {id: "private-foundation", label: "Private foundation"},
    {id: "company", label: "Company"},
    {id: "school", label: "School"},
    {id: "foreign-government", label: "Foreign government"},
    {id: "international-org", label: "International organization"},
  ];

  /**
   * The choices of the page's "Who gives it" filter. Each covers one or more provider
   * types, and every provider type is in exactly one. The page lists only the choices
   * that some program has.
   */
  static PROVIDER_GROUPS = [
    {id: "national", label: "National government", types: ["national-government"]},
    {id: "local", label: "City or province", types: ["local-government"]},
    {id: "private", label: "Foundations and companies", types: ["private-foundation", "company"]},
    {id: "school", label: "Schools", types: ["school"]},
    {id: "foreign", label: "Foreign governments", types: ["foreign-government"]},
    {id: "international", label: "International groups", types: ["international-org"]},
  ];

  static KINDS = [
    {id: "academic", label: "Academic"},
    {id: "need-based", label: "Financial need"},
    {id: "leadership", label: "Leadership"},
    {id: "sports", label: "Sports"},
    {id: "arts", label: "Arts"},
    {id: "group-specific", label: "For a specific group"},
    {id: "short-term", label: "Short-term program"},
  ];

  static APPLICATION_STATUSES = ["open", "upcoming", "closed", "rolling", "unknown"];

  static GRADE_SCALES = ["1to5", "percent", "4pt"];

  static DOCUMENTS = [
    "application-form", "psa-birth-certificate", "grades-report", "certificate-of-enrollment",
    "admission-notice", "income-proof", "certificate-of-indigency", "good-moral", "id-photo",
    "barangay-residency", "voter-certification", "recommendation-letter", "essay", "valid-id",
    "medical-certificate", "passport", "english-test", "pwd-id", "ip-certification", "4ps-proof",
    "ofw-proof", "solo-parent-id",
  ];

  /**
   * The four result groups, in the order the page shows them. The title is the short
   * Filipino phrase on the stamp; meaning says it in English.
   */
  static RESULT_GROUPS = [
    {id: "qualify", title: "Pasado ka!", meaning: "You qualify", blurb: "You meet every rule we can check."},
    {id: "almost", title: "Kaya pa!", meaning: "Almost there", blurb: "You miss one rule by a little."},
    {id: "check", title: "Silipin muna", meaning: "Check the official page", blurb: "A rule isn't confirmed yet, or depends on your school or on details you left out."},
    {id: "no", title: "Hindi pa ngayon", meaning: "Not this time", blurb: "A rule leaves you out for now."},
  ];

  /**
   * Return the label for an id in one of the lists above.
   *
   * :param list: One of the lists, such as Taxonomy.FIELDS.
   * :param id: The id to look up.
   * :param key: The property to return, "label" by default.
   * :return: The label, or the id itself when the list does not have it.
   */
  static label(list, id, key = "label") {
    const entry = list.find((item) => item.id === id);
    return entry ? (entry[key] || entry.label) : String(id);
  }

  /**
   * Return the ids of one of the lists above.
   *
   * :param list: One of the lists.
   * :return: The ids, in order.
   */
  static ids(list) {
    return list.map((item) => item.id);
  }

  /**
   * Return the region of a province.
   *
   * :param province: A province id from PROVINCES.
   * :return: The region id, or null when the province is unknown or has no region here.
   */
  static regionOf(province) {
    const entry = Taxonomy.PROVINCES.find((item) => item.id === province);
    return entry ? entry.region : null;
  }

  /**
   * Join words into a readable list: "a", "a or b", "a, b or c".
   *
   * :param words: The words.
   * :param joiner: The last joining word, "or" by default.
   * :return: The list as text.
   */
  static listText(words, joiner = "or") {
    if (words.length <= 1) {
      return words.join("");
    }
    return `${words.slice(0, -1).join(", ")} ${joiner} ${words[words.length - 1]}`;
  }
}
