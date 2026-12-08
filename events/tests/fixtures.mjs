// Made-up events for the tests: one of each kind of date, way to join and place. Their
// links are example.org, and none of them is real. Today in the tests is 2026-12-08.

/**
 * A made-up event that passes the checker. Its links are example.org: none of these
 * events is real.
 *
 * :param id: Its id.
 * :param fields: Fields to replace.
 * :return: The event.
 */
export function event(id, fields = {}) {
  return {
    id: id,
    title: "DOST-SEI Scholarship Info Session",
    kind: "info-session",
    scholarships: ["dost-sei-undergraduate-merit-ra7687"],
    organizer: "DOST Science Education Institute",
    organizerType: "national-government",
    when: {status: "confirmed", start: "2027-01-16", end: null, time: "9:00 AM", month: null, usually: null},
    mode: "online",
    place: null,
    cost: "Free",
    registration: {url: "https://example.org/register", closes: "2027-01-14", note: null},
    summary: "How to apply for the undergraduate scholarship.",
    officialUrl: "https://example.org/event",
    sources: ["https://example.org/source"],
    lastChecked: "2026-12-08",
    verification: "official",
    notes: null,
    ...fields,
  };
}

export const FIXTURES = [
  event("a-online-info-2027"),
  event("b-cebu-workshop-2027", {
    title: "CP-GIFTS Application Help Desk",
    kind: "application-workshop",
    scholarships: ["cebu-province-cp-gifts"],
    organizer: "Provincial Government of Cebu",
    organizerType: "local-government",
    when: {status: "confirmed", start: "2027-01-10", end: "2027-01-11", time: null, month: 1, usually: null},
    mode: "in-person",
    place: {nationwide: false, province: "Cebu", city: "Cebu City", venue: "Cebu Provincial Capitol"},
    cost: null,
    registration: null,
  }),
  event("c-hybrid-review-2026", {
    title: "Science Scholarship Exam Review",
    kind: "exam-review",
    organizer: "A science high school",
    organizerType: "school",
    when: {status: "confirmed", start: "2026-12-05", end: "2026-12-09", time: null, month: null, usually: null},
    mode: "hybrid",
    place: {nationwide: false, province: "Metro Manila", city: "Quezon City", venue: null},
  }),
  event("d-over-2026", {
    title: "College Scholarship Orientation",
    scholarships: ["sm-foundation-college-scholarship"],
    organizer: "SM Foundation",
    organizerType: "private-foundation",
    when: {status: "confirmed", start: "2026-12-01", end: null, time: null, month: null, usually: null},
  }),
  event("e-exam-nationwide-2027", {
    title: "DOST-SEI Scholarship Examination",
    kind: "exam-day",
    scholarships: ["dost-sei-undergraduate-merit-ra7687", "dost-sei-jlss"],
    when: {status: "expected", start: null, end: null, time: null, month: 10, usually: "Held in October in 2025 and 2026"},
    mode: "in-person",
    place: {nationwide: true, province: null, city: null, venue: null},
    registration: null,
  }),
  event("f-expected-march-2027", {
    title: "Study in Japan Fair",
    scholarships: ["mext-undergraduate-japan"],
    organizer: "Embassy of Japan in the Philippines",
    organizerType: "foreign-government",
    when: {status: "expected", start: null, end: null, time: null, month: 3, usually: "Held in March in 2026"},
    registration: null,
  }),
];
