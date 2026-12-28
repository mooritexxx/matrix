// Button labels are a frame plus a noun, so they can drift one half at a time.
// Saved states refer to both by number: add to the end, never remove.
export const frames = [
  "_", "the smaller _", "accept the _", "more _", "print this _", "_ (cont.)",
  "regional _", "about the _", "former _", "_ by weight", "return to _",
  "_ for schools", "decline _", "_ (north)", "our _", "a second _",
  "_, damp", "see also _", "_ 11-20", "without _", "_ in Welsh", "unlist _",
  "the late _", "_ policy", "today's _", "rename _",
];
export const nouns = [
  "gravel", "lake", "room", "ladder", "envelope", "Tuesday", "variations",
  "minutes", "knees", "stairs", "poultry", "index", "ferry", "soup", "members",
  "hinges", "Ordnance", "carpet", "siblings", "weather", "horn", "margarine",
  "tide", "corridor", "footnotes", "lamp", "Denmark", "applause", "wool",
  "bungalow", "Keith", "salt",
];
export const statuses = [
  "Results 11-20 of 6. Sorted by weight.",
  "This page was last updated by the previous page.",
  "Document: Done.",
  "You are here. You are also at Enquiries.",
  "Showing all doors. Hide doors.",
  "Transferring data from gravel...",
  "14 members online, 9 of them upstairs.",
  "Page 3 of the left half.",
  "Your session will expire in a field.",
  "Contents may be read in any order except this one.",
  "Text-only version: yes.",
  "Fonts supplied by the household.",
  "1 item remaining. It is not for you.",
  "Opened in a new Tuesday.",
  "Sound: seated.",
  "This area is maintained by its neighbours on alternate weeks.",
  "Best viewed at 800 x 600 metres.",
  "Search returned the lake.",
  "Your previous visit has been moved to the shelf.",
  "Loading picture of rope (41 of 40)",
  "Closed for lunch since the extension.",
  "There are no other pages with this humidity.",
  "Address not found. Address thanked.",
  "Welcome back, Members and Hinges.",
  "Sorted by surname of nearest animal.",
  "Printing. Please hold the far end.",
  "The guestbook is full of guests.",
  "Bookmark added to the soup.",
  "Currently: indoors, light wool.",
  "You have followed this link 0 times and it has noticed.",
  "Mirror sites: Hull, the hall, the other hall.",
  "Approx. 6 minutes by ferry on a standard connection.",
];
// [title, body, buttons, colour scheme]
export const popups = [
  ["Notice", "Your envelope has been measured. No action is required from the envelope.", ["OK"], 0],
  ["Ladder Office", "NOTICE TO HOLDERS OF THE 1988 LADDER: the ladder is now two ladders.", ["FIRST", "SECOND"], 1],
  ["Display", "This page is best viewed from Leicester.", ["OK", "TRAVEL"], 0],
  ["Counter", "You are visitor 0000004. Visitor 0000003 has been informed.", ["OK"], 2],
  ["The Committee", "The committee thanks you for your knees.", ["CLOSE", "CLOSE"], 0],
  ["Untitled - 2", "There is a better version of this window behind the building.", ["OK"], 3],
  ["Soup", "SOUP HAS CHANGED. If you were relying on the old soup, stand near the wall.", ["I WAS", "I WAS NOT"], 4],
  ["Reminder", "It is nearly quarter to. Please return all quarters.", ["RETURN", "NEARLY"], 0],
  ["CONGRATULATIONS", "You have been selected to remain approximately where you are.", ["REMAIN"], 5],
  ["Print", "The printer is ready. The printer has been ready since March.", ["PRINT", "SORRY"], 0],
  ["Members' Area", "Members may now use the left-hand air. Guests should continue with the usual air.", ["OK"], 1],
  ["Correction", "On page 9 we described the lake as 'nearby'. The lake has asked us to say 'adjacent'.", ["NOTED"], 3],
  ["Lost Property", "A corridor was handed in on Thursday. It is beige and answers to most names.", ["MINE", "NOT MINE"], 2],
  ["Question 7 of 2", "How many of your stairs are load-bearing emotionally?", ["ALL", "BOTH"], 0],
  ["Poultry", "THE HENS ARE NOT PART OF THE TOUR.", ["OK"], 4],
  ["Installation", "Installing carpet (87%). You may continue to use the floor beneath it.", ["CONTINUE"], 0],
  ["Denmark", "This notice has already been shown in Denmark, where it was well received.", ["CLOSE"], 1],
  ["From: Keith", "Has anybody moved the big scissors. It is not urgent but it is Friday.", ["REPLY TO ALL"], 3],
  ["Hearing Test", "If you can hear this window, press the lower button.", ["UPPER", "LOWER"], 0],
  ["Timetable", "The 14:10 will depart as a bungalow. Passengers for Goole should sit upstairs.", ["OK", "GOOLE"], 2],
  ["Statement", "We have never owned a horn. The horn is on loan. The horn is fine.", ["CLOSE"], 5],
  ["Weather", "Outlook for the hallway: bright at first, coats later.", ["COATS"], 1],
  ["Update", "Version 4 is here. Version 5 was here earlier and left a note.", ["LATER", "EARLIER"], 0],
  ["Safety", "Do not lean on the margin. The margin is decorative after 6 pm.", ["OK"], 4],
  ["Survey", "Thank you for completing the survey. Your answers were: rope, rope, sometimes, Mrs Alder.", ["CONFIRM"], 3],
  ["Archive", "The photographs of the opening ceremony have been replaced with the opening ceremony.", ["VIEW", "LEAVE"], 0],
  ["Salt", "One (1) salt remains.", ["OK"], 2],
  ["New Window", "This window was opened by the window you are about to close.", ["CLOSE"], 0],
  ["Choir", "The altos have been asked to stop at the railings.", ["ASK AGAIN"], 5],
  ["Warranty", "Your bannister is covered for wind, applause and a further eleven years.", ["OK", "ELEVEN"], 1],
];
// One for each room, in order. Whatever it says, it always leads there.
export const slabs = [
  "home (upstairs)", "fig. 14 (see fig. 14)", "low bandwidth carpet", "NEXT ROOM >>",
  "the lake (text only)", "click here for gravel", "our sponsors' hallway",
  "<< also next room", "back to previous weather", "list of lists by height",
  "Denmark mirror", "enlarge the hen", "see Keith", "if you are the ferry",
  "members' stairs",
];
// What can be chosen on the form: the room before, the room after, or each by turns.
export const choices = ["left", "other left", "both, in turn"];
export const chosen = [
  ["Left it is. The left has been told.", "You have chosen left. It was this or left.", "Left: noted, and leaning."],
  ["Other left selected. This is the popular one.", "The other left is on the other side of the left.", "Other left. Mr Pell would have said the same."],
  ["Both, in turn. Please take turns.", "Both, starting with one of them.", "Both lefts will be used until they are level."],
];
export const bath = "Keith: It is time for your bath";
export const minutes = [
  "MINUTES OF THE 41st MEETING. Present: all. Apologies: the west door. The minutes of the 42nd meeting were read and agreed. Mr Pell asked whether the lake was still being paid. It is. A vote was taken on the word 'mostly' and carried, mostly. The hinges were thanked individually.",
  "ITEM 4. GRAVEL. The new gravel has arrived and is older than the old gravel. Mrs Alder proposed walking on it. This was thought to be premature. It was agreed that the gravel be left out overnight and asked again. Action: everyone, except the person who normally does it.",
  "ITEM 4. HEATING. Members reported that the corridor is warm in one direction. An engineer attended and is now a member. The boiler will be painted a colder colour. Cost: two chairs. Mr Pell wished it recorded that he had been standing since Item 2. This was not recorded.",
  "ANY OTHER BUSINESS. There was other business. DATE OF NEXT MEETING: during this one. The meeting closed at 9.15 and again at 9.40. Tea was served by weight. The scissors were not discussed, at length. Copies of these minutes may be obtained by describing them to the secretary.",
];
export const items = [
  "1. gravel", "2. gravel (used)", "3. the coast, folded", "3. string", "5. a reasonable lid",
  "6. wool, or the idea", "7. Thursday's bread", "8. see 11", "9. nine", "10. loud paper",
  "10a. quiet paper", "12. a ferry (part)", "13. hinges, left", "14. hinges, other left", "15. lamp oil",
  "16. the word 'pantry'", "17. eels, declared", "18. string again", "2. gravel", "20. a tall receipt",
];
export const banners = [
  "FREE STAIRS", "ROPE! ROPE! ROPE!", "Is YOUR hallway north?", "Meet local weather",
  "10,000 lids", "This banner is resting", "BUNGALOWS BY POST", "Ask for the long spoon",
  "HAM RADIO (no radio)", "You may already be damp", "Hull 40 miles, Hull 41 miles", "WOOL WORKS",
];
// Filled in afresh each published day.
export const templates = [
  "Your {noun} is number {n} in the queue. The queue is in {place}.",
  "{person} has replied to the {noun}. The reply is {n} pages and mostly {noun}.",
  "The {noun} will be closed from {time} until {time}, or the other way about.",
  "{n} people in {place} are looking at this {noun}. One of them is {person}.",
  "We could not deliver your {noun}. It has been left with a neighbour in {place}.",
  "{place} is now {n} minutes closer. Please adjust your {noun}.",
  "Reminder: {person} is allergic to {noun} before {time}.",
  "Your {noun} has {n} unread {noun}.",
  "The {noun} you requested has been rounded up to {n}.",
  "On {day} the {noun} will be tested. If you hear nothing, that was it.",
  "{person} would like to add you to the {noun}.",
  "Error {n}: {noun} found.",
  "This {noun} has been approved for use in {place} by {person}, who is resting.",
  "Fewer than {n} remain. We are not able to say of what.",
];
export const slots = {
  place: ["Goole", "Denmark", "the hall", "Leicester", "the other hall", "Hull", "the annexe", "Fife", "the loft"],
  person: ["Mr Pell", "Mrs Alder", "Keith", "the west door", "the Treasurer", "a hen", "both Susans"],
  time: ["9.15", "9.40", "quarter to", "14:10", "lunch", "the second bell", "dusk"],
  day: ["Tuesday", "the old Tuesday", "Friday", "the 31st", "alternate Mondays"],
};
// Shown in place of the usual notices, to people who have been here a while.
export const later = [
  "Your envelope has been has been has been has been",
  "N TICE TO  OLDERS OF THE     LADD R: the ladd r is n w",
  "The lake is l  ke.",
  "Members are reminded are reminded are members are",
  "THE HENS THE HENS THE HENS THE HENS THE HENS ARE",
  "Please do not lean on the on the on the on the",
  "gravel gravel gravel gravel gravel OK gravel gravel",
  "You are visitor @@@@@@@. Visitor @@@@@@@ is you.",
  "The committee thanks the horn. The horn is your knees.",
  "It is nearly it is nearly it is nearly it is",
  "H s anyb dy m ved the b g sc ss rs. It is not",
  "SOUP HAS SOUP. If you were relying on the wall, stand near the soup.",
  "Page 9 of page 9 of page 9 of lake",
  "Hull 40 miles, Hull 40 miles, Hull 40 miles, Hull",
];
// What is said when a button is pressed. Some buttons do nothing else.
// By frame, for those.
export const replies = {
  2: ["You have accepted the _. It cannot now be returned to the shelf.", "Accepted. The _ will be told on Friday.", "Thank you for accepting the _. There were no other offers.", "Accepted, with the exception of the _."],
  4: ["Printing the _ (1 of 1 of 1).", "The _ came out sideways. This is the correct way.", "Printed. Please collect the _ from Leicester.", "Out of paper. Used the _."],
  6: ["The nearest regional _: Goole. The furthest: also Goole.", "In this region we say 'gravel'. We mean the _.", "Regional office for the _: closed, but warm.", "Your region has enough _."],
  7: ["About the _: we would rather not.", "About the _: 40 metres, slightly downhill.", "About the _: see under the _.", "About the _: Mr Pell started it."],
  8: ["The _ used to be a corridor. The corridor used to be Mrs Alder.", "Formerly the _. Currently also the _.", "The former _ sends its regards to the present one.", "No former _ on record. Several future."],
  14: ["Our _. Please use your own.", "Ours since 1988. The _ has not been told.", "We share the _ with the other hall, on alternate knees.", "Our _ has gone to a meeting about itself."],
  20: ["Mae'r llyn ar gau heddiw. (_)", "Dim byd i'w weld yma. (_)", "Mae'r cawl yn barod. (_)", "Nid yw'r ysgol yma. (_)"],
  23: ["It is our policy not to discuss the _ with the _.", "Policy on the _: indoors only, and never twice.", "The _ policy was agreed by a show of hats.", "Under the policy, the _ may sit down after 6 pm."],
};
// By effect, for the rest.
export const remarks = {
  bring: ["The _, as requested.", "Your _ has arrived. Please sign the floor.", "One _. No receipt."],
  smaller: ["Reduced to clear the _.", "Everything has been taken in at the _.", "This is the size the _ remembers."],
  more: ["More has been added to the _. It was already full.", "Enlarged to show the _.", "There is now more of it than there is _."],
  taller: ["Continued above.", "The _ continues overhead.", "(cont.) (cont.) (cont.)"],
  weight: ["Weighed. The _ was heavier than Thursday.", "Everything has been put down.", "Gravity supplied by the _."],
  turn: ["Returned to the _. The _ was facing the other way.", "Please face the back of the _.", "All items have been turned over to the _."],
  schools: ["Suitable for ages 5 to 5.", "The _ has been simplified for schools.", "Colours supplied by the headmaster."],
  decline: ["Declined. The _ took it well.", "The _ has been declined. All correspondence is closed.", "No further notices about the _."],
  north: ["All notices have gone to stand in the north.", "North is that way. The _ pointed.", "Please form an orderly north."],
  second: ["A second _ has been laid over the first.", "There is room for one more room.", "Both of these are the _."],
  damp: ["The _ has got into everything.", "Rising _.", "Please keep the _ below your knees."],
  also: ["See also. See also. See also.", "Others who saw the _ also saw these.", "Related to the _ by marriage."],
  crowd: ["Showing notices 11-20 of the _.", "Now serving numbers 11 to 20.", "The rest of the _ has caught up."],
  without: ["Half without the _.", "Some items were only here because of the _.", "Removed. It was mostly _."],
  scatter: ["Unlisted. The _ could be anywhere.", "The order of the _ has been withdrawn.", "Items may have moved in transit."],
  late: ["It is later than the _.", "The late _ is remembered by the light switch.", "Lights out at the request of the _."],
  floor: ["Today's _ is this colour.", "The floor has been told about the _.", "Tomorrow's _ is not available until yesterday."],
  rename: ["Renamed. All notices now mean something else.", "The _ is now known as the notices.", "Corrected in line with the _."],
  snow: ["Weather.", "Coats earlier than advertised.", "The forecast was for indoors."],
  spin: ["Variations 1 to 40, together.", "Everything has been given a turn.", "Clockwise members only."],
  yellow: ["It is all margarine now.", "Spread evenly.", "This used to be butter."],
  jump: ["Thank you. Thank you. Please sit down.", "A standing ovation from the furniture.", "Encore of the floor."],
};
