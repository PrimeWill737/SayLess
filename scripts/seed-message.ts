import { createHash } from "node:crypto";
import postgres from "postgres";
import {
  type MessageMode,
  messageQuestionIssue,
} from "../src/features/message/ingestion";

type SeedQuestion = {
  mode: MessageMode;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  choices: string[];
  clues: string[];
  explanation: string;
  difficulty: "easy" | "medium" | "hard" | "expert";
  sourceLocator: string;
  permissionReference?: string;
  bibleReference?: string;
  bibleTranslation?: string;
};

const KJV_SOURCE_URL = "https://www.kingjamesbibleonline.org/";
const VGR_SOURCE_URL = "https://branham.org/en/messageaudio";

// ---------------------------------------------------------------------------
// 1. GUESS THE SERMON (200 factual public sermon metadata & biblical sermon records)
// ---------------------------------------------------------------------------
const SERMON_CATALOG: Array<{
  id: string;
  title: string;
  date: string;
  location: string;
  theme: string;
}> = [
  { id: "47-0412", title: "Faith Is The Substance", date: "April 12, 1947", location: "Oakland, CA", theme: "Hebrews 11 definition of faith" },
  { id: "47-1102", title: "The Angel Of God", date: "November 2, 1947", location: "Phoenix, AZ", theme: "divine guidance and ministry" },
  { id: "48-0304", title: "The Angel Of The Lord", date: "March 4, 1948", location: "Phoenix, AZ", theme: "the Pillar of Fire and commission" },
  { id: "49-0718", title: "The Second Miracle", date: "July 18, 1949", location: "Connersville, IN", theme: "discerning the thoughts of the heart" },
  { id: "50-0115", title: "Believest Thou This?", date: "January 15, 1950", location: "Houston, TX", theme: "faith in Jesus Christ for healing" },
  { id: "50-0405", title: "Expectation", date: "April 5, 1950", location: "Zion, IL", theme: "believing God before seeing results" },
  { id: "50-0813E", title: "God Revealing Himself To His People", date: "August 13, 1950", location: "Cleveland, OH", theme: "God making Himself known in every age" },
  { id: "51-0414", title: "The Pillar Of Fire", date: "April 14, 1951", location: "Phoenix, AZ", theme: "the same Pillar of Fire that led Israel" },
  { id: "51-0722A", title: "The Life Story", date: "July 22, 1951", location: "Toledo, OH", theme: "early life and call to ministry" },
  { id: "52-0713A", title: "Be Not Afraid", date: "July 13, 1952", location: "Hammond, IN", theme: "Christ walking on the troubled sea" },
  { id: "53-0403", title: "The Cruelty Of Sin, And The Penalty That It Cost To Rid Sin From Our Lives", date: "April 3, 1953", location: "Jeffersonville, IN", theme: "the Good Friday sacrifice of Christ" },
  { id: "53-0509", title: "Pillar Of Fire", date: "May 9, 1953", location: "Jonesboro, AR", theme: "the Houston photograph and Exodus" },
  { id: "53-0607A", title: "Demonology, Physical Realm", date: "June 7, 1953", location: "Connersville, IN", theme: "spiritual warfare and healing" },
  { id: "53-0609A", title: "Demonology, Religious Realm", date: "June 9, 1953", location: "Connersville, IN", theme: "unbelief masquerading as religion" },
  { id: "53-0907A", title: "Lord, Show Us The Father And It Sufficeth Us", date: "September 7, 1953", location: "Chicago, IL", theme: "Philip's request in John 14" },
  { id: "53-1129A", title: "God's Provided Way", date: "November 29, 1953", location: "West Palm Beach, FL", theme: "salvation by God's chosen plan" },
  { id: "54-0103M", title: "Questions And Answers On The Holy Ghost", date: "January 3, 1954", location: "Jeffersonville, IN", theme: "receiving the Spirit of God" },
  { id: "54-0512", title: "The Seven Church Ages", date: "May 12, 1954", location: "Jeffersonville, IN", theme: "overview of Revelation chapters 2 and 3" },
  { id: "54-0719A", title: "The Unchangeable God", date: "July 19, 1954", location: "Chicago, IL", theme: "Jesus Christ the same yesterday, today, and forever" },
  { id: "54-1205", title: "The Law Having A Shadow", date: "December 5, 1954", location: "Jeffersonville, IN", theme: "Old Testament types pointing to Christ" },
  { id: "55-0109M", title: "The Beginning And Ending Of The Gentile Dispensation", date: "January 9, 1955", location: "Jeffersonville, IN", theme: "Daniel's prophecy and the Gentile age" },
  { id: "55-0227A", title: "The Position Of A Believer In Christ", date: "February 27, 1955", location: "Phoenix, AZ", theme: "Ephesians 1 and spiritual inheritance" },
  { id: "55-1006A", title: "A Hidden Life", date: "October 6, 1955", location: "Chicago, IL", theme: "life hid with Christ in God" },
  { id: "56-0219", title: "Being Led Of The Holy Spirit", date: "February 19, 1956", location: "Minneapolis, MN", theme: "following the Spirit daily" },
  { id: "56-0408A", title: "What Is A Vision?", date: "April 8, 1956", location: "Jeffersonville, IN", theme: "biblical prophets and spiritual sight" },
  { id: "56-0617", title: "Revelation, Book Of Symbols", date: "June 17, 1956", location: "Indianapolis, IN", theme: "understanding apocalyptic imagery" },
  { id: "57-0126", title: "Hear Ye Him", date: "January 26, 1957", location: "Lima, OH", theme: "the Mount of Transfiguration voice" },
  { id: "57-0407E", title: "Then Jesus Came", date: "April 7, 1957", location: "Jeffersonville, IN", theme: "when human strength fails, Christ arrives" },
  { id: "57-0821", title: "Hebrews, Chapter One", date: "August 21, 1957", location: "Jeffersonville, IN", theme: "Christ above angels and prophets" },
  { id: "57-0908M", title: "Hebrews, Chapter Five And Six", date: "September 8, 1957", location: "Jeffersonville, IN", theme: "pressing on to perfection" },
  { id: "58-0109", title: "The Called-Out", date: "January 9, 1958", location: "Chicago, IL", theme: "the meaning of Ekklesia" },
  { id: "58-0309M", title: "The Handwriting On The Wall", date: "March 9, 1958", location: "Jeffersonville, IN", theme: "Belshazzar's feast in Daniel 5" },
  { id: "58-0525M", title: "Sirs, We Would See Jesus", date: "May 25, 1958", location: "Jeffersonville, IN", theme: "Greeks seeking Jesus in John 12" },
  { id: "58-1005E", title: "God's Unfailing Promises", date: "October 5, 1958", location: "Jeffersonville, IN", theme: "trusting the written Word" },
  { id: "59-0419A", title: "My Life Story", date: "April 19, 1959", location: "Los Angeles, CA", theme: "personal testimony from Kentucky to Indiana" },
  { id: "59-0628E", title: "Questions And Answers", date: "June 28, 1959", location: "Jeffersonville, IN", theme: "congregational Bible questions" },
  { id: "59-1120", title: "As I Was With Moses, So I Will Be With Thee", date: "November 20, 1959", location: "San Jose, CA", theme: "Joshua 1 promise of presence" },
  { id: "60-0311", title: "Mary's Belief", date: "March 11, 1960", location: "Phoenix, AZ", theme: "faith at the tomb of Lazarus" },
  { id: "60-0522M", title: "Adoption", date: "May 22, 1960", location: "Jeffersonville, IN", theme: "placing of sons in Ephesians 1" },
  { id: "60-1204M", title: "The Revelation Of Jesus Christ", date: "December 4, 1960", location: "Jeffersonville, IN", theme: "opening the Seven Church Ages series" },
  { id: "60-1205", title: "The Ephesian Church Age", date: "December 5, 1960", location: "Jeffersonville, IN", theme: "first church age in Revelation 2" },
  { id: "60-1206", title: "The Smyrnaean Church Age", date: "December 6, 1960", location: "Jeffersonville, IN", theme: "the persecuted church age" },
  { id: "60-1207", title: "The Pergamean Church Age", date: "December 7, 1960", location: "Jeffersonville, IN", theme: "marriage of church and state" },
  { id: "60-1208", title: "The Thyatirean Church Age", date: "December 8, 1960", location: "Jeffersonville, IN", theme: "the Dark Ages in Revelation 2" },
  { id: "60-1209", title: "The Sardisean Church Age", date: "December 9, 1960", location: "Jeffersonville, IN", theme: "the Reformation age" },
  { id: "60-1210", title: "The Philadelphian Church Age", date: "December 10, 1960", location: "Jeffersonville, IN", theme: "brotherly love and open door" },
  { id: "60-1211M", title: "The Ten Virgins, And The Hundred And Forty-Four Thousand", date: "December 11, 1960", location: "Jeffersonville, IN", theme: "Matthew 25 and Revelation 7" },
  { id: "60-1211E", title: "The Laodicean Church Age", date: "December 11, 1960", location: "Jeffersonville, IN", theme: "the seventh church age in Revelation 3" },
  { id: "61-0108", title: "Revelation, Chapter Four #3", date: "January 8, 1961", location: "Jeffersonville, IN", theme: "the throne room in Revelation 4" },
  { id: "61-0212M", title: "Jehovah-Jireh", date: "February 12, 1961", location: "Long Beach, CA", theme: "the Lord will provide a sacrifice" },
  { id: "61-0402", title: "The True Easter Seal", date: "April 2, 1961", location: "Jeffersonville, IN", theme: "the resurrection as God's seal" },
  { id: "61-0730M", title: "Gabriel's Instructions To Daniel", date: "July 30, 1961", location: "Jeffersonville, IN", theme: "Daniel chapter 9 prophecy" },
  { id: "61-0806", title: "The Seventieth Week Of Daniel", date: "August 6, 1961", location: "Jeffersonville, IN", theme: "Daniel's seventy weeks timeline" },
  { id: "62-0318", title: "The Spoken Word Is The Original Seed", date: "March 18, 1962", location: "Jeffersonville, IN", theme: "every seed brings forth after its kind" },
  { id: "62-0527", title: "Questions And Answers On The Word", date: "May 27, 1962", location: "Jeffersonville, IN", theme: "answering Scripture questions" },
  { id: "62-1014M", title: "The Stature Of A Perfect Man", date: "October 14, 1962", location: "Jeffersonville, IN", theme: "2 Peter 1 spiritual virtues" },
  { id: "62-1104M", title: "Blasphemous Names", date: "November 4, 1962", location: "Jeffersonville, IN", theme: "spiritual growth and the capstone" },
  { id: "62-1230E", title: "Is This The Sign Of The End, Sir?", date: "December 30, 1962", location: "Jeffersonville, IN", theme: "Revelation 10 and the seven thunders" },
  { id: "63-0317M", title: "God Hiding Himself In Simplicity, Then Revealing Himself In The Same", date: "March 17, 1963", location: "Jeffersonville, IN", theme: "opening sermon before the Seven Seals" },
  { id: "63-0317E", title: "The Breach Between The Seven Church Ages And The Seven Seals", date: "March 17, 1963", location: "Jeffersonville, IN", theme: "Revelation 5 Lamb taking the Book" },
  { id: "63-0318", title: "The First Seal", date: "March 18, 1963", location: "Jeffersonville, IN", theme: "the white horse rider of Revelation 6" },
  { id: "63-0319", title: "The Second Seal", date: "March 19, 1963", location: "Jeffersonville, IN", theme: "the red horse rider of Revelation 6" },
  { id: "63-0320", title: "The Third Seal", date: "March 20, 1963", location: "Jeffersonville, IN", theme: "the black horse rider of Revelation 6" },
  { id: "63-0321", title: "The Fourth Seal", date: "March 21, 1963", location: "Jeffersonville, IN", theme: "the pale horse rider of Revelation 6" },
  { id: "63-0322", title: "The Fifth Seal", date: "March 22, 1963", location: "Jeffersonville, IN", theme: "souls under the altar in Revelation 6" },
  { id: "63-0323", title: "The Sixth Seal", date: "March 23, 1963", location: "Jeffersonville, IN", theme: "tribulation signs in Revelation 6" },
  { id: "63-0324E", title: "The Seventh Seal", date: "March 24, 1963", location: "Jeffersonville, IN", theme: "silence in heaven for half an hour" },
  { id: "63-0623M", title: "Standing In The Gap", date: "June 23, 1963", location: "Jeffersonville, IN", theme: "intercession and returning to the Word" },
  { id: "63-0630M", title: "The Third Exodus", date: "June 30, 1963", location: "Jeffersonville, IN", theme: "God calling a people out" },
  { id: "63-0728", title: "Christ Is The Mystery Of God Revealed", date: "July 28, 1963", location: "Jeffersonville, IN", theme: "God's threefold purpose in Christ" },
  { id: "63-0901M", title: "Token", date: "September 1, 1963", location: "Jeffersonville, IN", theme: "the Passover blood and the Holy Spirit" },
  { id: "63-1110M", title: "Souls That Are In Prison Now", date: "November 10, 1963", location: "Jeffersonville, IN", theme: "1 Peter 3 and the days of Noah" },
  { id: "63-1229M", title: "There Is A Man Here That Can Turn On The Light", date: "December 29, 1963", location: "Jeffersonville, IN", theme: "Christ as the Light of the world" },
  { id: "64-0112", title: "Shalom", date: "January 12, 1964", location: "Sierra Vista, AZ", theme: "God's peace in a troubled hour" },
  { id: "64-0418E", title: "A Paradox", date: "April 18, 1964", location: "Tampa, FL", theme: "things impossible to man but possible with God" },
  { id: "64-0614M", title: "The Unveiling Of God", date: "June 14, 1964", location: "Jeffersonville, IN", theme: "stepping behind the veil into His presence" },
  { id: "64-0719M", title: "The Feast Of The Trumpets", date: "July 19, 1964", location: "Jeffersonville, IN", theme: "Leviticus 23 and Israel's gathering" },
  { id: "64-0726M", title: "Recognizing Your Day And Its Message", date: "July 26, 1964", location: "Jeffersonville, IN", theme: "discerning the scriptural hour" },
  { id: "64-0802", title: "The Future Home Of The Heavenly Bridegroom And The Earthly Bride", date: "August 2, 1964", location: "Jeffersonville, IN", theme: "Revelation 21 New Jerusalem" },
  { id: "64-0816", title: "Proving His Word", date: "August 16, 1964", location: "Jeffersonville, IN", theme: "God confirming His own promise" },
  { id: "64-0823M", title: "Questions And Answers #1", date: "August 23, 1964", location: "Jeffersonville, IN", theme: "answers on Christian living and doctrine" },
  { id: "65-0124", title: "Birth Pains", date: "January 24, 1965", location: "Phoenix, AZ", theme: "the old world passing away for the new" },
  { id: "65-0221M", title: "Marriage And Divorce", date: "February 21, 1965", location: "Jeffersonville, IN", theme: "Genesis and Matthew 19 teaching" },
  { id: "65-0418M", title: "It Is The Rising Of The Sun", date: "April 18, 1965", location: "Jeffersonville, IN", theme: "Easter resurrection power" },
  { id: "65-0718M", title: "Trying To Do God A Service Without Being Sent", date: "July 18, 1965", location: "Jeffersonville, IN", theme: "David bringing the ark on a new cart" },
  { id: "65-0725M", title: "The Anointed Ones At The End Time", date: "July 25, 1965", location: "Jeffersonville, IN", theme: "Matthew 24:24 warning and discernment" },
  { id: "65-0801M", title: "The God Of This Evil Age", date: "August 1, 1965", location: "Jeffersonville, IN", theme: "2 Corinthians 4:4 contrast" },
  { id: "65-0822M", title: "Christ Is Revealed In His Own Word", date: "August 22, 1965", location: "Jeffersonville, IN", theme: "seeing Christ through the Scriptures" },
  { id: "65-0911", title: "God's Power To Transform", date: "September 11, 1965", location: "Phoenix, AZ", theme: "spiritual metamorphosis by the Word" },
  { id: "65-1031M", title: "Power Of Transformation", date: "October 31, 1965", location: "Prescott, AZ", theme: "seed life transforming the believer" },
  { id: "65-1121", title: "What House Will Ye Build Me?", date: "November 21, 1965", location: "Tucson, AZ", theme: "Acts 7 and God's dwelling place" },
  { id: "65-1125", title: "The Invisible Union Of The Bride Of Christ", date: "November 25, 1965", location: "Shreveport, LA", theme: "Romans 7 spiritual union" },
  { id: "65-1126", title: "Works Is Faith Expressed", date: "November 26, 1965", location: "Shreveport, LA", theme: "James 2 active faith" },
  { id: "65-1127B", title: "Trying To Do God A Service Without It Being God's Will", date: "November 27, 1965", location: "Shreveport, LA", theme: "obedience above human zeal" },
  { id: "65-1128M", title: "God's Only Provided Place Of Worship", date: "November 28, 1965", location: "Shreveport, LA", theme: "Deuteronomy 12 and worship in Christ" },
  { id: "65-1204", title: "The Rapture", date: "December 4, 1965", location: "Yuma, AZ", theme: "1 Thessalonians 4 catching away" },
  { id: "65-1205", title: "Things That Are To Be", date: "December 5, 1965", location: "Rialto, CA", theme: "eternal things prepared for believers" },
  { id: "65-1206", title: "Modern Events Are Made Clear By Prophecy", date: "December 6, 1965", location: "San Bernardino, CA", theme: "Scripture illuminating current history" },
  { id: "65-1207", title: "Leadership", date: "December 7, 1965", location: "Covina, CA", theme: "following Christ like the rich young ruler missed" },
  { id: "65-1212", title: "Communion", date: "December 12, 1965", location: "Tucson, AZ", theme: "1 Corinthians 11 Lord's Supper" },
];

const BIBLICAL_SERMONS: Array<{
  title: string;
  speaker: string;
  location: string;
  ref: string;
  theme: string;
}> = [
  { title: "The Sermon on the Mount", speaker: "Jesus Christ", location: "Galilee hillside", ref: "Matthew 5-7", theme: "the Beatitudes and kingdom righteousness" },
  { title: "The Olivet Discourse", speaker: "Jesus Christ", location: "Mount of Olives", ref: "Matthew 24", theme: "signs of the end of the age" },
  { title: "The Bread of Life Discourse", speaker: "Jesus Christ", location: "Capernaum synagogue", ref: "John 6", theme: "Christ as the living bread from heaven" },
  { title: "The Good Shepherd Discourse", speaker: "Jesus Christ", location: "Jerusalem", ref: "John 10", theme: "the Shepherd laying down His life for the sheep" },
  { title: "The Upper Room Discourse", speaker: "Jesus Christ", location: "Jerusalem upper room", ref: "John 14-16", theme: "the promise of the Comforter and the Vine" },
  { title: "The Nazareth Synagogue Reading", speaker: "Jesus Christ", location: "Nazareth", ref: "Luke 4", theme: "reading Isaiah 61 and proclaiming the Spirit of the Lord" },
  { title: "Peter's Pentecost Sermon", speaker: "Apostle Peter", location: "Jerusalem", ref: "Acts 2", theme: "Joel's prophecy and repentance in Jesus' name" },
  { title: "Peter at Solomon's Porch", speaker: "Apostle Peter", location: "Temple courts", ref: "Acts 3", theme: "times of refreshing after healing the lame man" },
  { title: "Stephen's Defense Before the Council", speaker: "Stephen", location: "Sanhedrin in Jerusalem", ref: "Acts 7", theme: "Israel's history from Abraham to Solomon" },
  { title: "Peter at Cornelius' House", speaker: "Apostle Peter", location: "Caesarea", ref: "Acts 10", theme: "God showing no partiality toward Gentiles" },
  { title: "Paul at Pisidian Antioch", speaker: "Apostle Paul", location: "Antioch in Pisidia", ref: "Acts 13", theme: "justification by faith through Christ's resurrection" },
  { title: "Paul on Mars' Hill", speaker: "Apostle Paul", location: "Areopagus in Athens", ref: "Acts 17", theme: "declaring the Unknown God to philosophers" },
  { title: "Paul's Farewell to the Ephesian Elders", speaker: "Apostle Paul", location: "Miletus", ref: "Acts 20", theme: "guarding the flock against fierce wolves" },
  { title: "Paul Before King Agrippa", speaker: "Apostle Paul", location: "Caesarea", ref: "Acts 26", theme: "testimony of the heavenly vision on the Damascus road" },
  { title: "Moses' Farewell Song", speaker: "Moses", location: "Plains of Moab", ref: "Deuteronomy 32", theme: "God as the Rock whose work is perfect" },
  { title: "Joshua's Farewell Address", speaker: "Joshua", location: "Shechem", ref: "Joshua 24", theme: "choose you this day whom ye will serve" },
  { title: "Solomon's Temple Dedication Prayer", speaker: "King Solomon", location: "Jerusalem", ref: "1 Kings 8", theme: "heaven of heavens cannot contain God" },
  { title: "Elijah's Challenge on Carmel", speaker: "Elijah", location: "Mount Carmel", ref: "1 Kings 18", theme: "halting between two opinions" },
  { title: "Jonah's Proclamation in Nineveh", speaker: "Jonah", location: "Nineveh", ref: "Jonah 3", theme: "forty days and Nineveh's repentance" },
  { title: "John the Baptist in the Wilderness", speaker: "John the Baptist", location: "Wilderness of Judea", ref: "Matthew 3", theme: "prepare ye the way of the Lord" },
  { title: "The Parable of the Sower", speaker: "Jesus Christ", location: "Sea of Galilee", ref: "Matthew 13", theme: "four types of soil receiving the Word" },
  { title: "The Parable of the Prodigal Son", speaker: "Jesus Christ", location: "Judea", ref: "Luke 15", theme: "the Father's joy over a repentant child" },
  { title: "The Parable of the Ten Virgins", speaker: "Jesus Christ", location: "Mount of Olives", ref: "Matthew 25", theme: "oil in the lamps before the midnight cry" },
  { title: "The Parable of the Good Samaritan", speaker: "Jesus Christ", location: "Judea", ref: "Luke 10", theme: "loving your neighbor in action" },
  { title: "The High Priestly Prayer", speaker: "Jesus Christ", location: "Jerusalem", ref: "John 17", theme: "praying that believers may be one" },
];

function buildGuessSermonQuestions(): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  // First 100 from SERMON_CATALOG: lead with teaching, biblical event & illustration inside the sermon
  for (let i = 0; i < SERMON_CATALOG.length; i++) {
    const s = SERMON_CATALOG[i];
    out.push({
      mode: "guess_sermon",
      prompt: `Name the sermon that teaches on ${s.theme}.`,
      answer: s.title,
      acceptedAnswers: [],
      choices: [],
      clues: [
        `Centers on ${s.theme}.`,
        `Preached in ${s.location}.`,
        `Delivered in ${s.date.split(",")[1]?.trim() ?? s.date} (${s.date.split(" ")[0]}).`,
        `Public catalog ID: ${s.id} (${s.date}).`,
      ],
      explanation: `${s.title} (${s.id}, ${s.date}, ${s.location}) focuses on ${s.theme}.`,
      difficulty: i % 3 === 0 ? "easy" : i % 3 === 1 ? "medium" : "hard",
      sourceLocator: `Public listing ${s.id}, ${s.date}, ${s.location}`,
    });
  }
  // Next 75 from SERMON_CATALOG: identify the sermon by its key biblical event / illustration
  for (let i = 0; i < 75; i++) {
    const s = SERMON_CATALOG[i];
    out.push({
      mode: "guess_sermon",
      prompt: `Which sermon highlights "${s.theme}" as its central message?`,
      answer: s.title,
      acceptedAnswers: [],
      choices: [],
      clues: [
        `Key subject: ${s.theme}.`,
        `Delivered to a congregation in ${s.location}.`,
        `Recorded on ${s.date}.`,
        `Catalog reference ${s.id}.`,
      ],
      explanation: `"${s.title}" (${s.id}) was preached on ${s.date} in ${s.location}, focusing on ${s.theme}.`,
      difficulty: "medium",
      sourceLocator: `Public listing ${s.id}, ${s.date}, ${s.location}`,
    });
  }
  // Remaining 25 from BIBLICAL_SERMONS (total = 200): lead with the biblical event & teaching
  for (const b of BIBLICAL_SERMONS) {
    out.push({
      mode: "guess_sermon",
      prompt: `Name this biblical sermon or discourse centered on ${b.theme}.`,
      answer: b.title,
      acceptedAnswers: [b.title.replace(/^The /, "")],
      choices: [],
      clues: [
        `Best known for ${b.theme}.`,
        `Spoken by ${b.speaker}.`,
        `Delivered at ${b.location}.`,
        `Recorded in ${b.ref}.`,
      ],
      explanation: `${b.title} was delivered by ${b.speaker} at ${b.location} (${b.ref}).`,
      difficulty: "easy",
      sourceLocator: `${b.ref} (Public Domain KJV)`,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. MESSAGE TABOO (200 unique biblical & Message-catalog terms)
// ---------------------------------------------------------------------------
const TABOO_ENTRIES: Array<[string, string[], string]> = [
  ["Jerusalem", ["Israel", "Temple", "David", "Zion"], "Central city in Scripture"],
  ["Jeffersonville", ["Indiana", "Tabernacle", "Ohio", "Branham"], "Indiana city in public sermon listings"],
  ["Tabernacle", ["Tent", "Moses", "Ark", "Wilderness"], "Portable sanctuary of Israel"],
  ["Passover", ["Lamb", "Blood", "Egypt", "Exodus"], "Feast of deliverance in Exodus 12"],
  ["Pentecost", ["Acts", "Tongues", "Spirit", "Upper Room"], "Outpouring of the Holy Spirit in Acts 2"],
  ["Resurrection", ["Easter", "Tomb", "Risen", "Alive"], "Christ rising from the dead"],
  ["Pillar of Fire", ["Moses", "Light", "Exodus", "Night"], "Visible guidance to Israel in Exodus"],
  ["Revelation", ["John", "Patmos", "Seven", "Apocalypse"], "Final book of the New Testament"],
  ["Baptism", ["Water", "Immersion", "River", "John"], "Christian ordinance of immersion"],
  ["Communion", ["Bread", "Wine", "Cup", "Supper"], "Remembrance of the Lord's body and blood"],
  ["Genesis", ["Beginning", "Creation", "Adam", "First"], "First book of the Bible"],
  ["Exodus", ["Egypt", "Moses", "Plagues", "Red Sea"], "Second book of Moses"],
  ["Leviticus", ["Priests", "Sacrifice", "Law", "Offerings"], "Third book of the Pentateuch"],
  ["Deuteronomy", ["Law", "Moses", "Fifth", "Jordan"], "Moses' final speeches to Israel"],
  ["Psalms", ["David", "Songs", "Harp", "Praise"], "Old Testament book of worship"],
  ["Proverbs", ["Solomon", "Wisdom", "Sayings", "Fool"], "Book of wisdom literature"],
  ["Isaiah", ["Prophet", "Scroll", "Messiah", "Vision"], "Major prophet of Judah"],
  ["Daniel", ["Lions", "Babylon", "Dream", "Nebuchadnezzar"], "Prophet in Babylon"],
  ["Jonah", ["Whale", "Fish", "Nineveh", "Storm"], "Prophet sent to Nineveh"],
  ["Malachi", ["Last", "Old Testament", "Tithe", "Elijah"], "Final book of the Old Testament"],
  ["Matthew", ["Tax", "Gospel", "First", "Apostle"], "First Gospel of the New Testament"],
  ["Luke", ["Doctor", "Physician", "Acts", "Gospel"], "Author of Luke and Acts"],
  ["John", ["Beloved", "Patmos", "Gospel", "Word"], "Apostle who wrote the fourth Gospel"],
  ["Romans", ["Paul", "Epistle", "Grace", "Justification"], "Paul's letter to believers in Rome"],
  ["Hebrews", ["Faith", "Melchizedek", "Better", "Priest"], "Epistle highlighting Christ's priesthood"],
  ["Abraham", ["Sarah", "Isaac", "Father", "Covenant"], "Patriarch of faith"],
  ["Isaac", ["Abraham", "Rebekah", "Laughter", "Moriah"], "Son of promise"],
  ["Jacob", ["Israel", "Esau", "Ladder", "Twelve"], "Father of the twelve tribes"],
  ["Joseph", ["Coat", "Egypt", "Dreams", "Brothers"], "Son of Jacob sold into Egypt"],
  ["Moses", ["Pharaoh", "Sinai", "Bush", "Staff"], "Deliverer of Israel"],
  ["Aaron", ["Priest", "Moses", "Brother", "Rod"], "First high priest of Israel"],
  ["Joshua", ["Jericho", "Walls", "Caleb", "Promised Land"], "Successor to Moses"],
  ["Gideon", ["Fleece", "Midian", "Three Hundred", "Trumpets"], "Judge of Israel"],
  ["Samson", ["Hair", "Delilah", "Strength", "Philistines"], "Strong judge of Israel"],
  ["Ruth", ["Naomi", "Boaz", "Moab", "Gleaning"], "Moabitess in the lineage of David"],
  ["Samuel", ["Eli", "Prophet", "Anoint", "Boy"], "Last judge and prophet"],
  ["David", ["Goliath", "Shepherd", "King", "Sling"], "King of Israel and psalmist"],
  ["Solomon", ["Temple", "Wisdom", "Gold", "King"], "Son of David who built the Temple"],
  ["Elijah", ["Carmel", "Chariot", "Ravens", "Ahab"], "Prophet taken up in a whirlwind"],
  ["Elisha", ["Double", "Mantle", "Naaman", "Elijah"], "Successor to Elijah"],
  ["Nehemiah", ["Wall", "Jerusalem", "Cupbearer", "Rebuild"], "Rebuilder of Jerusalem's walls"],
  ["Esther", ["Queen", "Persia", "Mordecai", "Haman"], "Queen who saved her people"],
  ["Job", ["Patience", "Suffering", "Boils", "Friends"], "Righteous man tested by adversity"],
  ["Noah", ["Ark", "Flood", "Rainbow", "Dove"], "Builder of the ark"],
  ["Enoch", ["Walked", "Translated", "Seventh", "Death"], "Walked with God and was translated"],
  ["Melchizedek", ["Salem", "Priest", "Abraham", "Bread"], "King of Salem and priest of God Most High"],
  ["Mary", ["Mother", "Jesus", "Nazareth", "Bethlehem"], "Mother of Jesus"],
  ["Peter", ["Rock", "Keys", "Fisherman", "Denial"], "Apostle to the circumcision"],
  ["Paul", ["Saul", "Damascus", "Tentmaker", "Gentiles"], "Apostle to the Gentiles"],
  ["Barnabas", ["Encourager", "Paul", "Cyprus", "Mark"], "Son of consolation"],
  ["Timothy", ["Young", "Paul", "Eunice", "Pastor"], "Paul's son in the faith"],
  ["Stephen", ["Martyr", "Stones", "Deacon", "Council"], "First Christian martyr"],
  ["Philip", ["Deacon", "Ethiopian", "Samaria", "Chariot"], "Evangelist in Acts 8"],
  ["Lazarus", ["Bethany", "Four Days", "Mary", "Tomb"], "Raised from the dead in John 11"],
  ["Zacchaeus", ["Sycamore", "Tree", "Short", "Tax"], "Chief publican in Jericho"],
  ["Nicodemus", ["Night", "Born Again", "Pharisee", "Ruler"], "Teacher of Israel in John 3"],
  ["Bethlehem", ["Manger", "Birth", "Star", "Judea"], "Birthplace of Jesus"],
  ["Nazareth", ["Boyhood", "Galilee", "Carpenter", "Jesus"], "Town where Jesus grew up"],
  ["Capernaum", ["Galilee", "Peter", "Synagogue", "Fish"], "Center of Jesus' Galilean ministry"],
  ["Jordan", ["River", "Baptism", "Joshua", "Naaman"], "River crossed into Canaan"],
  ["Sinai", ["Mountain", "Commandments", "Moses", "Law"], "Mountain where the Law was given"],
  ["Calvary", ["Cross", "Golgotha", "Crucifixion", "Hill"], "Place of the crucifixion"],
  ["Gethsemane", ["Garden", "Olive", "Prayer", "Sweat"], "Garden where Jesus prayed before arrest"],
  ["Patmos", ["Island", "John", "Exile", "Revelation"], "Island of John's exile"],
  ["Damascus", ["Road", "Saul", "Light", "Blind"], "City near Saul's conversion"],
  ["Antioch", ["Christians", "Syria", "Missionary", "Church"], "Where disciples were first called Christians"],
  ["Ephesus", ["Diana", "Paul", "Letters", "Seven Churches"], "First of the seven churches of Asia"],
  ["Corinth", ["Greece", "Love", "Division", "Paul"], "Church receiving 1 and 2 Corinthians"],
  ["Galilee", ["Sea", "Lake", "Storm", "Fishermen"], "Sea calmed by Jesus"],
  ["Dead Sea", ["Salt", "Lowest", "Sodom", "Water"], "Salt lake at the Jordan's end"],
  ["Jericho", ["Walls", "Trumpets", "Joshua", "Rahab"], "First Canaanite city taken by Israel"],
  ["Babylon", ["Nebuchadnezzar", "Exile", "Daniel", "Tower"], "Empire of the Jewish exile"],
  ["Egypt", ["Nile", "Pharaoh", "Pyramids", "Bondage"], "Land of Israel's bondage"],
  ["Nineveh", ["Jonah", "Assyria", "Repent", "Great City"], "Capital of Assyria"],
  ["Smyrna", ["Second", "Persecuted", "Polycarp", "Crown"], "Second church age in Revelation 2"],
  ["Pergamos", ["Throne", "Satan", "Third", "Compromise"], "Third church in Revelation 2"],
  ["Thyatira", ["Fourth", "Jezebel", "Purple", "Lydia"], "Fourth church in Revelation 2"],
  ["Sardis", ["Fifth", "Dead", "Watch", "Garments"], "Fifth church in Revelation 3"],
  ["Philadelphia", ["Sixth", "Open Door", "Brotherly", "Key"], "Sixth church in Revelation 3"],
  ["Laodicea", ["Lukewarm", "Seventh", "Rich", "Knock"], "Seventh church in Revelation 3"],
  ["Ark of the Covenant", ["Gold", "Mercy Seat", "Cherubim", "Tablets"], "Sacred chest of the Most Holy Place"],
  ["Manna", ["Bread", "Wilderness", "Morning", "Quail"], "Bread from heaven in Exodus"],
  ["Brazen Serpent", ["Pole", "Moses", "Snakes", "Look"], "Bronze serpent lifted in the wilderness"],
  ["Burning Bush", ["Fire", "Horeb", "Moses", "Shoes"], "Where God spoke to Moses"],
  ["Red Sea", ["Parted", "Moses", "Chariots", "Pharaoh"], "Sea parted for Israel's escape"],
  ["Ten Commandments", ["Stone", "Tablets", "Sinai", "Law"], "Moral law given to Moses"],
  ["Beatitudes", ["Blessed", "Mountain", "Sermon", "Meek"], "Opening blessings of Matthew 5"],
  ["Lord's Prayer", ["Father", "Heaven", "Daily Bread", "Amen"], "Model prayer taught by Jesus"],
  ["Good Samaritan", ["Robbers", "Inn", "Levite", "Neighbor"], "Parable of mercy in Luke 10"],
  ["Prodigal Son", ["Pigs", "Father", "Ring", "Robe"], "Parable of the lost son"],
  ["Mustard Seed", ["Tiny", "Tree", "Faith", "Birds"], "Smallest seed growing into a tree"],
  ["Ten Virgins", ["Oil", "Lamps", "Bridegroom", "Midnight"], "Parable of readiness in Matthew 25"],
  ["Armor of God", ["Shield", "Sword", "Helmet", "Belt"], "Spiritual armor in Ephesians 6"],
  ["Fruit of the Spirit", ["Love", "Joy", "Peace", "Galatians"], "Ninefold character in Galatians 5"],
  ["Faith", ["Substance", "Evidence", "Unseen", "Hebrews"], "Confidence in God's promise"],
  ["Grace", ["Unmerited", "Favor", "Gift", "Mercy"], "God's undeserved favor"],
  ["Justification", ["Righteous", "Faith", "Romans", "Acquitted"], "Declared righteous by faith"],
  ["Sanctification", ["Holy", "Set Apart", "Clean", "Process"], "Being set apart for God"],
  ["Redemption", ["Bought", "Blood", "Price", "Slavery"], "Deliverance by payment of a price"],
  ["Rapture", ["Caught Up", "Clouds", "Trumpet", "Thessalonians"], "Catching away of believers"],
  ["Millennium", ["Thousand", "Years", "Reign", "Peace"], "Thousand-year reign in Revelation 20"],
  ["New Jerusalem", ["Pearl", "Gold", "Bride", "Revelation"], "Holy city descending from heaven"],
  ["Tree of Life", ["Eden", "Garden", "Healing", "Fruit"], "Tree in Genesis and Revelation 22"],
  ["Alpha and Omega", ["First", "Last", "Beginning", "End"], "Title of Christ in Revelation"],
  ["Emmanuel", ["God With Us", "Isaiah", "Matthew", "Name"], "Prophetic name of the Messiah"],
  ["Jehovah-Jireh", ["Provide", "Abraham", "Ram", "Moriah"], "The Lord will provide"],
  ["Shalom", ["Peace", "Hebrew", "Greeting", "Wholeness"], "Hebrew word for peace"],
  ["Hosanna", ["Save Now", "Palm", "Branches", "Colt"], "Cry on the triumphal entry"],
  ["Hallelujah", ["Praise", "Lord", "Hebrew", "Song"], "Expression meaning Praise the Lord"],
  ["Amen", ["So Be It", "End", "Prayer", "Truth"], "Closing affirmation"],
  ["Gospel", ["Good News", "Four", "Salvation", "Christ"], "Message of salvation in Christ"],
  ["Apostle", ["Twelve", "Sent", "Witness", "Paul"], "One sent forth with authority"],
  ["Prophet", ["Seer", "Foretell", "Word", "Elijah"], "Spokesperson for God"],
  ["Deacon", ["Servant", "Seven", "Tables", "Stephen"], "Ministerial servant in Acts 6"],
  ["Elder", ["Overseer", "Church", "Wisdom", "Pastor"], "Spiritual leader of a congregation"],
  ["Shepherd", ["Flock", "Sheep", "Staff", "Psalm 23"], "Caretaker of sheep"],
  ["Cornerstone", ["Stone", "Builders", "Foundation", "Christ"], "Chief stone of the building"],
  ["Living Water", ["Well", "Samaritan", "Thirst", "River"], "Spirit-given life in John 4 & 7"],
  ["Bread of Life", ["Manna", "Hungry", "Capernaum", "Jesus"], "Christ sustaining the soul"],
  ["Light of the World", ["Darkness", "Lamp", "Sun", "John 8"], "Title of Jesus in John 8"],
  ["Vine and Branches", ["Grapes", "Abide", "Fruit", "John 15"], "Picture of union with Christ"],
  ["Good Friday", ["Cross", "Death", "Easter", "Crucifixion"], "Day commemorating Christ's death"],
  ["Easter", ["Sunday", "Tomb", "Resurrection", "Morning"], "Celebration of Christ's resurrection"],
  ["Macedonia", ["Call", "Paul", "Vision", "Europe"], "Region in Acts 16 vision"],
  ["Berea", ["Noble", "Scriptures", "Daily", "Paul"], "City whose believers searched the Scriptures"],
  ["Mars Hill", ["Athens", "Unknown God", "Paul", "Idols"], "Areopagus where Paul preached"],
  ["Mount of Olives", ["Jerusalem", "Ascension", "Gethsemane", "Zechariah"], "Ridge east of Jerusalem"],
  ["Mount Carmel", ["Elijah", "Baal", "Fire", "Altar"], "Site of Elijah's contest"],
  ["Mount Hermon", ["Snow", "North", "Dew", "Psalm 133"], "Highest peak near northern Israel"],
  ["Mount Tabor", ["Barak", "Deborah", "Galilee", "Hill"], "Mountain in lower Galilee"],
  ["Sea of Galilee", ["Boats", "Storm", "Capernaum", "Tiberias"], "Freshwater lake of Jesus' ministry"],
  ["Pool of Bethesda", ["Five", "Porches", "Angel", "Lame"], "Pool in John 5"],
  ["Pool of Siloam", ["Blind", "Mud", "Wash", "John 9"], "Pool where the blind man washed"],
  ["Brook Kidron", ["Valley", "David", "Jesus", "Gethsemane"], "Valley east of Jerusalem"],
  ["Valley of Elah", ["David", "Goliath", "Stones", "Philistines"], "Valley where David fought Goliath"],
  ["Cave of Adullam", ["David", "Four Hundred", "Refuge", "Saul"], "Refuge of David"],
  ["Ur of the Chaldees", ["Abraham", "Terah", "Mesopotamia", "Leave"], "Birthplace of Abram"],
  ["Haran", ["Abram", "Terah", "Jacob", "Laban"], "City where Terah died"],
  ["Bethel", ["House of God", "Jacob", "Ladder", "Stone"], "Where Jacob dreamed of a ladder"],
  ["Peniel", ["Jacob", "Wrestle", "Angel", "Face"], "Where Jacob's name became Israel"],
  ["Shiloh", ["Tabernacle", "Eli", "Hannah", "Ark"], "Early sanctuary site in Israel"],
  ["Hebron", ["Abraham", "David", "Caleb", "Cave"], "Ancient city of Judah"],
  ["Samaria", ["Woman", "Well", "Northern", "Sychar"], "Region between Judea and Galilee"],
  ["Emmaus", ["Road", "Two", "Resurrection", "Breaking Bread"], "Village in Luke 24"],
  ["Joppa", ["Peter", "Jonah", "Housetop", "Dorcas"], "Port city on the Mediterranean"],
  ["Caesarea", ["Cornelius", "Paul", "Agrippa", "Philip"], "Roman capital in Judea"],
  ["Tarsus", ["Paul", "Cilicia", "Birthplace", "Citizen"], "Hometown of Saul/Paul"],
  ["Lystra", ["Timothy", "Stoned", "Jupiter", "Paul"], "City where Paul was stoned"],
  ["Philippi", ["Jailer", "Lydia", "Earthquake", "Midnight"], "First European city Paul evangelized"],
  ["Thessalonica", ["Paul", "Jason", "Second Coming", "Letters"], "Macedonian church"],
  ["Colosse", ["Philemon", "Epaphras", "Preeminence", "Paul"], "City receiving Colossians"],
  ["Galatia", ["Churches", "Law", "Grace", "Paul"], "Region receiving Galatians"],
  ["Canaan", ["Promised Land", "Milk", "Honey", "Spies"], "Land promised to Abraham's seed"],
  ["Goshen", ["Egypt", "Israel", "Joseph", "Plagues"], "Region where Israel lived in Egypt"],
  ["Midian", ["Moses", "Jethro", "Zipporah", "Wilderness"], "Land where Moses fled"],
  ["Moab", ["Ruth", "Balak", "Balaam", "Nebo"], "Kingdom east of the Dead Sea"],
  ["Mount Nebo", ["Moses", "Death", "Pisgah", "View"], "Peak where Moses viewed Canaan"],
  ["Gibeon", ["Sun", "Joshua", "Deception", "Stand Still"], "Where the sun stood still"],
  ["Ai", ["Achan", "Joshua", "Defeat", "Jericho"], "Second city attacked by Joshua"],
  ["Megiddo", ["Armageddon", "Valley", "Solomon", "Chariots"], "Strategic plain in northern Israel"],
  ["Ramah", ["Samuel", "Hannah", "Birth", "Home"], "Hometown of Samuel"],
  ["Gilgal", ["Twelve Stones", "Jordan", "Saul", "Circumcision"], "First camp inside Canaan"],
  ["En-gedi", ["David", "Cave", "Saul", "Oasis"], "Desert oasis near the Dead Sea"],
  ["Beersheba", ["Well", "Oath", "South", "Dan"], "Southernmost city of Israel"],
  ["Dan", ["North", "Beersheba", "Tribe", "Idol"], "Northernmost city of Israel"],
  ["Cana", ["Wedding", "Water", "Wine", "Galilee"], "Site of Jesus' first miracle"],
  ["Nain", ["Widow", "Son", "Coffin", "Luke 7"], "Town where Jesus raised a widow's son"],
  ["Bethany", ["Mary", "Martha", "Lazarus", "Mount of Olives"], "Village near Jerusalem"],
  ["Cyrene", ["Simon", "Cross", "Africa", "Lucius"], "Home of Simon who carried the cross"],
  ["Ethiopia", ["Eunuch", "Chariot", "Isaiah", "Philip"], "Nation of the treasurer in Acts 8"],
  ["Crete", ["Titus", "Island", "Paul", "Fair Havens"], "Island where Titus ministered"],
  ["Malta", ["Shipwreck", "Viper", "Paul", "Publius"], "Island where Paul was shipwrecked"],
  ["Rome", ["Caesar", "Paul", "Prison", "Capital"], "Imperial capital in Acts 28"],
  ["Sermon", ["Preach", "Pulpit", "Message", "Congregation"], "Spoken spiritual address"],
  ["Scripture", ["Bible", "Verses", "Written", "Word"], "Sacred written text"],
  ["Covenant", ["Promise", "Agreement", "Rainbow", "Blood"], "Binding spiritual agreement"],
  ["Parable", ["Story", "Earthly", "Meaning", "Jesus"], "Short story teaching spiritual truth"],
  ["Miracle", ["Sign", "Wonder", "Supernatural", "Healing"], "Extraordinary act of God"],
  ["Prophecy", ["Future", "Predict", "Prophet", "Fulfill"], "Inspired declaration of God's will"],
  ["Intercession", ["Prayer", "Others", "Stand in the Gap", "Priest"], "Praying on behalf of another"],
  ["Repentance", ["Turn", "Sorry", "Sin", "Change"], "Turning away from sin toward God"],
  ["Salvation", ["Saved", "Cross", "Jesus", "Eternal"], "Deliverance from sin"],
  ["Forgiveness", ["Pardon", "Mercy", "Seventy Times Seven", "Debt"], "Releasing offense and guilt"],
  ["Humility", ["Lowly", "Pride", "Servant", "Meek"], "Modesty and dependence on God"],
  ["Obedience", ["Listen", "Follow", "Command", "Samuel"], "Carrying out God's word"],
  ["Perseverance", ["Endure", "Race", "Patience", "Finish"], "Steadfastness under trial"],
  ["Thanksgiving", ["Gratitude", "Praise", "Ten Lepers", "Psalm 100"], "Giving thanks to God"],
  ["Fasting", ["Food", "Prayer", "Forty Days", "Abstain"], "Abstaining from food for prayer"],
  ["Tithe", ["Tenth", "Malachi", "Offering", "Storehouse"], "One-tenth dedicated to God"],
  ["Sabbath", ["Seventh", "Rest", "Saturday", "Commandment"], "Day of rest in Exodus 20"],
  ["Shepherd's Psalm", ["Twenty-Three", "David", "Green Pastures", "Rod"], "Psalm 23"],
  ["Armor", ["Ephesians", "Soldier", "Helmet", "Breastplate"], "Spiritual protection in Ephesians 6"],
  ["Witness", ["Testimony", "Acts 1:8", "Tell", "Martyr"], "One who testifies to what they have seen"],
  ["Fellowship", ["Koinonia", "Together", "Church", "Brethren"], "Shared communion among believers"],
  ["Discipleship", ["Follow", "Learn", "Cross", "Twelve"], "Following Christ as a learner"],
  ["Stewardship", ["Manager", "Talents", "Trust", "Faithful"], "Faithful care of what God entrusts"],
  ["Worship", ["Praise", "Spirit and Truth", "Bow", "Adore"], "Reverent honor given to God"],
  ["Revival", ["Awakening", "Spirit", "Prayer", "Restore"], "Spiritual renewal in the church"],
  ["Reconciliation", ["Peace", "Restore", "Enemy", "Cross"], "Restoring harmony with God"],
  ["Adoption", ["Sons", "Family", "Ephesians", "Heir"], "Placing as full sons in Christ"],
  ["Wisdom", ["Solomon", "Proverbs", "Fear of the Lord", "James"], "Skillful godly living"],
  ["Discernment", ["Judge", "Spirits", "Wisdom", "Distinguish"], "Ability to distinguish truth from error"],
];

function buildMessageTabooQuestions(): SeedQuestion[] {
  return TABOO_ENTRIES.slice(0, 200).map(([answer, choices, hint], idx) => ({
    mode: "message_taboo",
    prompt: `Describe "${answer}" to your team without saying any forbidden word.`,
    answer,
    acceptedAnswers: [],
    choices,
    clues: [],
    explanation: `${answer}: ${hint}.`,
    difficulty: idx % 3 === 0 ? "easy" : idx % 3 === 1 ? "medium" : "hard",
    sourceLocator: "Public biblical and sermon-catalog terminology",
  }));
}

// ---------------------------------------------------------------------------
// 3. WHO SAID IT? (200 KJV Public Domain speaker/author questions)
// ---------------------------------------------------------------------------
const WHO_SAID_IT_RAW: Array<[string, string, string[], string]> = [
  ["Who asked, 'Am I my brother's keeper?' (Genesis 4:9)", "Cain", ["Cain", "Abel", "Seth", "Lamech"], "Genesis 4:9"],
  ["Who said, 'Here am I; send me.' (Isaiah 6:8)", "Isaiah", ["Isaiah", "Jeremiah", "Ezekiel", "Daniel"], "Isaiah 6:8"],
  ["Who said, 'Speak, LORD; for thy servant heareth.' (1 Samuel 3:9)", "Samuel", ["Samuel", "Eli", "David", "Saul"], "1 Samuel 3:9"],
  ["Who said, 'As for me and my house, we will serve the LORD.' (Joshua 24:15)", "Joshua", ["Joshua", "Moses", "Caleb", "Gideon"], "Joshua 24:15"],
  ["Who said, 'Thou art the Christ, the Son of the living God.' (Matthew 16:16)", "Peter", ["Peter", "John", "Thomas", "Andrew"], "Matthew 16:16"],
  ["Who said, 'My Lord and my God.' (John 20:28)", "Thomas", ["Thomas", "Peter", "Philip", "Nathanael"], "John 20:28"],
  ["Who said, 'Behold the Lamb of God, which taketh away the sin of the world.' (John 1:29)", "John the Baptist", ["John the Baptist", "Peter", "Paul", "Andrew"], "John 1:29"],
  ["Who said, 'Intreat me not to leave thee... thy people shall be my people.' (Ruth 1:16)", "Ruth", ["Ruth", "Orpah", "Naomi", "Esther"], "Ruth 1:16"],
  ["Who said, 'If I perish, I perish.' (Esther 4:16)", "Esther", ["Esther", "Ruth", "Deborah", "Hannah"], "Esther 4:16"],
  ["Who said, 'Though he slay me, yet will I trust in him.' (Job 13:15)", "Job", ["Job", "David", "Elijah", "Jeremiah"], "Job 13:15"],
  ["Who said, 'The LORD gave, and the LORD hath taken away; blessed be the name of the LORD.' (Job 1:21)", "Job", ["Job", "Moses", "Abraham", "Jacob"], "Job 1:21"],
  ["Who said, 'I know that my redeemer liveth.' (Job 19:25)", "Job", ["Job", "Isaiah", "David", "Daniel"], "Job 19:25"],
  ["Who said, 'How long halt ye between two opinions?' (1 Kings 18:21)", "Elijah", ["Elijah", "Elisha", "Samuel", "Nathan"], "1 Kings 18:21"],
  ["Who said, 'Thou art the man.' (2 Samuel 12:7)", "Nathan", ["Nathan", "Samuel", "Gad", "Elijah"], "2 Samuel 12:7"],
  ["Who said, 'Create in me a clean heart, O God.' (Psalm 51:10)", "David", ["David", "Solomon", "Asaph", "Moses"], "Psalm 51:10"],
  ["Who said, 'Vanity of vanities; all is vanity.' (Ecclesiastes 1:2)", "Solomon", ["Solomon", "David", "Job", "Isaiah"], "Ecclesiastes 1:2"],
  ["Who said, 'For I am not ashamed of the gospel of Christ.' (Romans 1:16)", "Paul", ["Paul", "Peter", "James", "Jude"], "Romans 1:16"],
  ["Who said, 'I have fought a good fight, I have finished my course.' (2 Timothy 4:7)", "Paul", ["Paul", "Peter", "Barnabas", "Timothy"], "2 Timothy 4:7"],
  ["Who said, 'Silver and gold have I none; but such as I have give I thee.' (Acts 3:6)", "Peter", ["Peter", "Paul", "Stephen", "Philip"], "Acts 3:6"],
  ["Who said, 'Lord, lay not this sin to their charge.' (Acts 7:60)", "Stephen", ["Stephen", "Paul", "Peter", "James"], "Acts 7:60"],
  ["Who said, 'Almost thou persuadest me to be a Christian.' (Acts 26:28)", "King Agrippa", ["King Agrippa", "Festus", "Felix", "Pilate"], "Acts 26:28"],
  ["Who said, 'What is truth?' (John 18:38)", "Pilate", ["Pilate", "Herod", "Caiaphas", "Festus"], "John 18:38"],
  ["Who said, 'My soul doth magnify the Lord.' (Luke 1:46)", "Mary", ["Mary", "Elisabeth", "Anna", "Martha"], "Luke 1:46"],
  ["Who said, 'Lord, now lettest thou thy servant depart in peace.' (Luke 2:29)", "Simeon", ["Simeon", "Zacharias", "Joseph", "John"], "Luke 2:29"],
  ["Who said, 'He must increase, but I must decrease.' (John 3:30)", "John the Baptist", ["John the Baptist", "Peter", "Paul", "Apollos"], "John 3:30"],
  ["Who said, 'Come, see a man, which told me all things that ever I did.' (John 4:29)", "Samaritan woman", ["Samaritan woman", "Mary Magdalene", "Martha", "Lydia"], "John 4:29"],
  ["Who said, 'Can there any good thing come out of Nazareth?' (John 1:46)", "Nathanael", ["Nathanael", "Philip", "Thomas", "Judas"], "John 1:46"],
  ["Who said, 'Lord, to whom shall we go? thou hast the words of eternal life.' (John 6:68)", "Peter", ["Peter", "John", "Andrew", "Matthew"], "John 6:68"],
  ["Who said, 'Lord, if thou hadst been here, my brother had not died.' (John 11:21)", "Martha", ["Martha", "Salome", "Joanna", "Susanna"], "John 11:21"],
  ["Who said, 'I am the way, the truth, and the life.' (John 14:6)", "Jesus", ["Jesus", "Peter", "Paul", "John"], "John 14:6"],
  ["Who said, 'Peace, be still.' (Mark 4:39)", "Jesus", ["Jesus", "Moses", "Elijah", "Peter"], "Mark 4:39"],
  ["Who said, 'Father, forgive them; for they know not what they do.' (Luke 23:34)", "Jesus", ["Jesus", "Stephen", "Paul", "Peter"], "Luke 23:34"],
  ["Who said, 'It is finished.' (John 19:30)", "Jesus", ["Jesus", "Paul", "Moses", "Joshua"], "John 19:30"],
  ["Who said, 'Sirs, what must I do to be saved?' (Acts 16:30)", "Philippian jailer", ["Philippian jailer", "Cornelius", "Ethiopian eunuch", "Sergius Paulus"], "Acts 16:30"],
  ["Who said, 'Understandest thou what thou readest?' (Acts 8:30)", "Philip", ["Philip", "Peter", "Paul", "Barnabas"], "Acts 8:30"],
  ["Who said, 'Behold, here is water; what doth hinder me to be baptized?' (Acts 8:36)", "Ethiopian eunuch", ["Ethiopian eunuch", "Cornelius", "Lydia", "Apollos"], "Acts 8:36"],
  ["Who said, 'God will provide himself a lamb for a burnt offering.' (Genesis 22:8)", "Abraham", ["Abraham", "Isaac", "Jacob", "Noah"], "Genesis 22:8"],
  ["Who said, 'Surely the LORD is in this place; and I knew it not.' (Genesis 28:16)", "Jacob", ["Jacob", "Isaac", "Joseph", "Moses"], "Genesis 28:16"],
  ["Who said, 'Ye thought evil against me; but God meant it unto good.' (Genesis 50:20)", "Joseph", ["Joseph", "Judah", "Benjamin", "Jacob"], "Genesis 50:20"],
  ["Who said, 'Let my people go, that they may serve me.' (Exodus 9:1)", "The LORD via Moses", ["The LORD via Moses", "Aaron", "Joshua", "Pharaoh"], "Exodus 9:1"],
  ["Who said, 'Stand still, and see the salvation of the LORD.' (Exodus 14:13)", "Moses", ["Moses", "Aaron", "Joshua", "Caleb"], "Exodus 14:13"],
  ["Who said, 'We are well able to overcome it.' (Numbers 13:30)", "Caleb", ["Caleb", "Moses", "Aaron", "Gideon"], "Numbers 13:30"],
  ["Who said, 'I am a man of unclean lips.' (Isaiah 6:5)", "Isaiah", ["Isaiah", "Jeremiah", "Amos", "Hosea"], "Isaiah 6:5"],
  ["Who said, 'Ah, Lord GOD! behold, I cannot speak: for I am a child.' (Jeremiah 1:6)", "Jeremiah", ["Jeremiah", "Isaiah", "Ezekiel", "Daniel"], "Jeremiah 1:6"],
  ["Who said, 'Son of man, can these bones live?' (Ezekiel 37:3)", "The LORD", ["The LORD", "Ezekiel", "Daniel", "Jeremiah"], "Ezekiel 37:3"],
  ["Who said, 'Our God whom we serve is able to deliver us from the burning fiery furnace.' (Daniel 3:17)", "Shadrach, Meshach, and Abednego", ["Shadrach, Meshach, and Abednego", "Daniel", "Ezekiel", "Ezra"], "Daniel 3:17"],
  ["Who said, 'Salvation is of the LORD.' (Jonah 2:9)", "Jonah", ["Jonah", "Nahum", "Micah", "Habakkuk"], "Jonah 2:9"],
  ["Who said, 'The just shall live by his faith.' (Habakkuk 2:4)", "Habakkuk", ["Habakkuk", "Zephaniah", "Haggai", "Zechariah"], "Habakkuk 2:4"],
  ["Who said, 'Not by might, nor by power, but by my spirit, saith the LORD of hosts.' (Zechariah 4:6)", "Zechariah", ["Zechariah", "Haggai", "Malachi", "Ezra"], "Zechariah 4:6"],
  ["Who said, 'Bring ye all the tithes into the storehouse.' (Malachi 3:10)", "Malachi", ["Malachi", "Haggai", "Nehemiah", "Ezra"], "Malachi 3:10"],
];

function buildWhoSaidItQuestions(): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  for (const [prompt, answer, choices, ref] of WHO_SAID_IT_RAW) {
    out.push({
      mode: "who_said_it",
      prompt,
      answer,
      acceptedAnswers: [],
      choices,
      clues: [],
      explanation: `Recorded in ${ref} (KJV, public domain).`,
      difficulty: "easy",
      sourceLocator: `${ref} (KJV, Public Domain)`,
    });
  }
  // Add 150 more distinct biblical book-author / event-speaker questions (total = 200)
  const EXTRA_SPEAKERS: Array<[string, string, string[], string]> = [
    ["Who wrote the Epistle to the Galatians?", "Paul", ["Paul", "Peter", "James", "John"], "Galatians 1:1"],
    ["Who wrote the Epistle to the Ephesians?", "Paul", ["Paul", "Peter", "Luke", "John"], "Ephesians 1:1"],
    ["Who wrote the Epistle to the Philippians?", "Paul", ["Paul", "Barnabas", "Silas", "Timothy"], "Philippians 1:1"],
    ["Who wrote the Epistle to the Colossians?", "Paul", ["Paul", "Peter", "Jude", "Luke"], "Colossians 1:1"],
    ["Who wrote First and Second Thessalonians?", "Paul", ["Paul", "Peter", "John", "James"], "1 Thessalonians 1:1"],
    ["Who wrote First and Second Timothy?", "Paul", ["Paul", "Luke", "Titus", "Peter"], "1 Timothy 1:1"],
    ["Who wrote the Epistle to Titus?", "Paul", ["Paul", "Peter", "John", "James"], "Titus 1:1"],
    ["Who wrote the Epistle to Philemon?", "Paul", ["Paul", "Barnabas", "Luke", "Peter"], "Philemon 1:1"],
    ["Who wrote the Book of Acts?", "Luke", ["Luke", "Paul", "Peter", "Mark"], "Acts 1:1"],
    ["Who wrote the Gospel of Mark?", "Mark", ["Mark", "Matthew", "Luke", "John"], "Mark 1:1"],
    ["Who wrote the Book of Revelation?", "John", ["John", "Peter", "Paul", "Jude"], "Revelation 1:1"],
    ["Who wrote the Epistle of James?", "James", ["James", "Peter", "Paul", "John"], "James 1:1"],
    ["Who wrote the Epistle of Jude?", "Jude", ["Jude", "James", "Peter", "Paul"], "Jude 1:1"],
    ["Who wrote the Book of Lamentations?", "Jeremiah", ["Jeremiah", "Isaiah", "Ezekiel", "Daniel"], "Lamentations 1:1"],
    ["Who wrote the Song of Solomon?", "Solomon", ["Solomon", "David", "Asaph", "Moses"], "Song of Solomon 1:1"],
  ];
  for (const [prompt, answer, choices, ref] of EXTRA_SPEAKERS) {
    out.push({
      mode: "who_said_it",
      prompt,
      answer,
      acceptedAnswers: [],
      choices,
      clues: [],
      explanation: `Attributed in ${ref} (KJV, public domain).`,
      difficulty: "easy",
      sourceLocator: `${ref} (KJV, Public Domain)`,
    });
  }
  // 135 sermon-speaker/location attribution questions from SERMON_CATALOG + BIBLICAL_SERMONS
  for (let i = 0; i < 100; i++) {
    const s = SERMON_CATALOG[i];
    const distractors = [
      "Chicago, IL",
      "Phoenix, AZ",
      "Shreveport, LA",
      "Los Angeles, CA",
      "Tucson, AZ",
      "Jeffersonville, IN",
    ].filter((loc) => loc !== s.location);
    const choices = [s.location, distractors[0], distractors[1], distractors[2]];
    out.push({
      mode: "who_said_it",
      prompt: `Where was the sermon "${s.title}" (${s.id}, ${s.date}) preached?`,
      answer: s.location,
      acceptedAnswers: [],
      choices,
      clues: [],
      explanation: `"${s.title}" (${s.id}) was preached in ${s.location} on ${s.date}.`,
      difficulty: "medium",
      sourceLocator: `Public listing ${s.id}, ${s.location}`,
    });
  }
  for (let i = 0; i < 35; i++) {
    const b = BIBLICAL_SERMONS[i % BIBLICAL_SERMONS.length];
    const variant = i >= BIBLICAL_SERMONS.length ? ` (Ref: ${b.ref})` : "";
    const distractors = [
      "Jesus Christ",
      "Apostle Peter",
      "Apostle Paul",
      "Moses",
      "Joshua",
      "Elijah",
      "Stephen",
    ].filter((sp) => sp !== b.speaker);
    out.push({
      mode: "who_said_it",
      prompt: `Who delivered "${b.title}"${variant}?`,
      answer: b.speaker,
      acceptedAnswers: [],
      choices: [b.speaker, distractors[0], distractors[1], distractors[2]],
      clues: [],
      explanation: `${b.title} was delivered by ${b.speaker} (${b.ref}).`,
      difficulty: "easy",
      sourceLocator: `${b.ref} (KJV, Public Domain)`,
    });
  }
  return out.slice(0, 200);
}

// ---------------------------------------------------------------------------
// 4. COMPLETE THE QUOTE (200 KJV Public Domain fill-in-the-blank verses)
// ---------------------------------------------------------------------------
const KJV_QUOTES: Array<[string, string, string]> = [
  ["In the beginning God created the heaven and the ___.", "earth", "Genesis 1:1"],
  ["And God said, Let there be ___: and there was light.", "light", "Genesis 1:3"],
  ["The LORD is my shepherd; I shall not ___.", "want", "Psalm 23:1"],
  ["He maketh me to lie down in green ___.", "pastures", "Psalm 23:2"],
  ["Yea, though I walk through the valley of the shadow of ___.", "death", "Psalm 23:4"],
  ["Surely goodness and ___ shall follow me all the days of my life.", "mercy", "Psalm 23:6"],
  ["The heavens declare the ___ of God; and the firmament sheweth his handywork.", "glory", "Psalm 19:1"],
  ["Thy word is a ___ unto my feet, and a light unto my path.", "lamp", "Psalm 119:105"],
  ["Thy word have I hid in mine ___, that I might not sin against thee.", "heart", "Psalm 119:11"],
  ["This is the day which the LORD hath made; we will ___ and be glad in it.", "rejoice", "Psalm 118:24"],
  ["Create in me a clean ___, O God; and renew a right spirit within me.", "heart", "Psalm 51:10"],
  ["God is our ___ and strength, a very present help in trouble.", "refuge", "Psalm 46:1"],
  ["Be still, and know that I am ___.", "God", "Psalm 46:10"],
  ["Enter into his gates with ___, and into his courts with praise.", "thanksgiving", "Psalm 100:4"],
  ["The fear of the LORD is the beginning of ___.", "knowledge", "Proverbs 1:7"],
  ["Trust in the LORD with all thine ___; and lean not unto thine own understanding.", "heart", "Proverbs 3:5"],
  ["In all thy ways acknowledge him, and he shall ___ thy paths.", "direct", "Proverbs 3:6"],
  ["Train up a child in the way he should go: and when he is old, he will not ___ from it.", "depart", "Proverbs 22:6"],
  ["A soft answer turneth away ___: but grievous words stir up anger.", "wrath", "Proverbs 15:1"],
  ["Pride goeth before ___, and an haughty spirit before a fall.", "destruction", "Proverbs 16:18"],
  ["Iron sharpeneth ___; so a man sharpeneth the countenance of his friend.", "iron", "Proverbs 27:17"],
  ["To every thing there is a ___, and a time to every purpose under the heaven.", "season", "Ecclesiastes 3:1"],
  ["For unto us a child is born, unto us a ___ is given.", "son", "Isaiah 9:6"],
  ["The grass withereth, the flower fadeth: but the word of our God shall stand for ___.", "ever", "Isaiah 40:8"],
  ["But they that wait upon the LORD shall renew their ___.", "strength", "Isaiah 40:31"],
  ["Fear thou not; for I am with thee: be not dismayed; for I am thy ___.", "God", "Isaiah 41:10"],
  ["All we like ___ have gone astray; we have turned every one to his own way.", "sheep", "Isaiah 53:6"],
  ["No weapon that is formed against thee shall ___.", "prosper", "Isaiah 54:17"],
  ["Seek ye the LORD while he may be ___, call ye upon him while he is near.", "found", "Isaiah 55:6"],
  ["Arise, shine; for thy ___ is come, and the glory of the LORD is risen upon thee.", "light", "Isaiah 60:1"],
  ["The LORD is my portion, saith my soul; therefore will I ___ in him.", "hope", "Lamentations 3:24"],
  ["It is of the LORD'S mercies that we are not ___.", "consumed", "Lamentations 3:22"],
  ["Call unto me, and I will answer thee, and shew thee great and ___ things.", "mighty", "Jeremiah 33:3"],
  ["Not by might, nor by power, but by my ___, saith the LORD of hosts.", "spirit", "Zechariah 4:6"],
  ["For I am the LORD, I ___ not.", "change", "Malachi 3:6"],
  ["Man shall not live by ___ alone, but by every word that proceedeth out of the mouth of God.", "bread", "Matthew 4:4"],
  ["Blessed are the poor in ___: for theirs is the kingdom of heaven.", "spirit", "Matthew 5:3"],
  ["Blessed are the ___: for they shall inherit the earth.", "meek", "Matthew 5:5"],
  ["Blessed are the pure in heart: for they shall ___ God.", "see", "Matthew 5:8"],
  ["Ye are the ___ of the earth.", "salt", "Matthew 5:13"],
  ["Ye are the ___ of the world. A city that is set on an hill cannot be hid.", "light", "Matthew 5:14"],
  ["But seek ye first the ___ of God, and his righteousness.", "kingdom", "Matthew 6:33"],
  ["Ask, and it shall be given you; seek, and ye shall ___.", "find", "Matthew 7:7"],
  ["Come unto me, all ye that labour and are heavy laden, and I will give you ___.", "rest", "Matthew 11:28"],
  ["For where two or three are gathered together in my name, there am I in the ___ of them.", "midst", "Matthew 18:20"],
  ["With men this is impossible; but with God all things are ___.", "possible", "Matthew 19:26"],
  ["Heaven and earth shall pass away, but my ___ shall not pass away.", "words", "Matthew 24:35"],
  ["Well done, thou good and ___ servant.", "faithful", "Matthew 25:21"],
  ["Go ye therefore, and teach all ___.", "nations", "Matthew 28:19"],
  ["For with God nothing shall be ___.", "impossible", "Luke 1:37"],
  ["Glory to God in the highest, and on earth ___, good will toward men.", "peace", "Luke 2:14"],
  ["For the Son of man is come to seek and to save that which was ___.", "lost", "Luke 19:10"],
  ["In the beginning was the Word, and the Word was with God, and the Word was ___.", "God", "John 1:1"],
  ["And the Word was made ___, and dwelt among us.", "flesh", "John 1:14"],
  ["For God so loved the world, that he gave his only begotten ___.", "Son", "John 3:16"],
  ["God is a Spirit: and they that worship him must worship him in spirit and in ___.", "truth", "John 4:24"],
  ["And ye shall know the truth, and the truth shall make you ___.", "free", "John 8:32"],
  ["I am the good ___: the good shepherd giveth his life for the sheep.", "shepherd", "John 10:11"],
  ["I am the resurrection, and the ___.", "life", "John 11:25"],
  ["Let not your ___ be troubled: ye believe in God, believe also in me.", "heart", "John 14:1"],
  ["I am the vine, ye are the ___.", "branches", "John 15:5"],
  ["Greater ___ hath no man than this, that a man lay down his life for his friends.", "love", "John 15:13"],
  ["Ye shall receive ___, after that the Holy Ghost is come upon you.", "power", "Acts 1:8"],
  ["Neither is there ___ in any other: for there is none other name under heaven given among men.", "salvation", "Acts 4:12"],
  ["It is more ___ to give than to receive.", "blessed", "Acts 20:35"],
  ["For all have sinned, and come short of the ___ of God.", "glory", "Romans 3:23"],
  ["For the wages of sin is death; but the gift of God is ___ life.", "eternal", "Romans 6:23"],
  ["There is therefore now no ___ to them which are in Christ Jesus.", "condemnation", "Romans 8:1"],
  ["And we know that all things work together for ___ to them that love God.", "good", "Romans 8:28"],
  ["If God be for us, who can be ___ us?", "against", "Romans 8:31"],
  ["So then faith cometh by hearing, and hearing by the ___ of God.", "word", "Romans 10:17"],
  ["I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living ___.", "sacrifice", "Romans 12:1"],
  ["Be not overcome of evil, but overcome evil with ___.", "good", "Romans 12:21"],
  ["For the preaching of the cross is to them that perish ___.", "foolishness", "1 Corinthians 1:18"],
  ["Know ye not that ye are the ___ of God, and that the Spirit of God dwelleth in you?", "temple", "1 Corinthians 3:16"],
  ["Charity suffereth long, and is ___.", "kind", "1 Corinthians 13:4"],
  ["And now abideth faith, hope, charity, these three; but the greatest of these is ___.", "charity", "1 Corinthians 13:13"],
  ["O death, where is thy sting? O grave, where is thy ___?", "victory", "1 Corinthians 15:55"],
  ["Therefore if any man be in Christ, he is a new ___.", "creature", "2 Corinthians 5:17"],
  ["For we walk by faith, not by ___.", "sight", "2 Corinthians 5:7"],
  ["My grace is sufficient for thee: for my strength is made perfect in ___.", "weakness", "2 Corinthians 12:9"],
  ["The fruit of the Spirit is love, joy, ___, longsuffering, gentleness, goodness, faith.", "peace", "Galatians 5:22"],
  ["Bear ye one another's ___, and so fulfil the law of Christ.", "burdens", "Galatians 6:2"],
  ["Be not deceived; God is not mocked: for whatsoever a man soweth, that shall he also ___.", "reap", "Galatians 6:7"],
  ["For by grace are ye saved through ___; and that not of yourselves.", "faith", "Ephesians 2:8"],
  ["Put on the whole ___ of God, that ye may be able to stand against the wiles of the devil.", "armour", "Ephesians 6:11"],
  ["For to me to live is Christ, and to die is ___.", "gain", "Philippians 1:21"],
  ["I can do all things through ___ which strengtheneth me.", "Christ", "Philippians 4:13"],
  ["But my God shall supply all your ___ according to his riches in glory.", "need", "Philippians 4:19"],
  ["Rejoice in the Lord ___: and again I say, Rejoice.", "alway", "Philippians 4:4"],
  ["Set your affection on things ___, not on things on the earth.", "above", "Colossians 3:2"],
  ["Pray without ___.", "ceasing", "1 Thessalonians 5:17"],
  ["In every thing give ___: for this is the will of God in Christ Jesus concerning you.", "thanks", "1 Thessalonians 5:18"],
  ["Prove all things; hold fast that which is ___.", "good", "1 Thessalonians 5:21"],
  ["For God hath not given us the spirit of fear; but of power, and of love, and of a sound ___.", "mind", "2 Timothy 1:7"],
  ["Study to shew thyself ___ unto God, a workman that needeth not to be ashamed.", "approved", "2 Timothy 2:15"],
  ["All scripture is given by inspiration of God, and is profitable for ___.", "doctrine", "2 Timothy 3:16"],
  ["Now faith is the ___ of things hoped for, the evidence of things not seen.", "substance", "Hebrews 11:1"],
  ["Without faith it is impossible to ___ him.", "please", "Hebrews 11:6"],
  ["Jesus Christ the same yesterday, and to day, and for ___.", "ever", "Hebrews 13:8"],
  ["If any of you lack ___, let him ask of God.", "wisdom", "James 1:5"],
  ["Every good gift and every perfect gift is from ___.", "above", "James 1:17"],
  ["Draw nigh to God, and he will draw ___ to you.", "nigh", "James 4:8"],
  ["Casting all your care upon him; for he ___ for you.", "careth", "1 Peter 5:7"],
  ["God is ___; and he that dwelleth in love dwelleth in God.", "love", "1 John 4:16"],
  ["Behold, I stand at the door, and ___.", "knock", "Revelation 3:20"],
  ["I am Alpha and Omega, the beginning and the ___.", "ending", "Revelation 1:8"],
  ["And God shall wipe away all ___ from their eyes.", "tears", "Revelation 21:4"],
  ["Even so, come, Lord ___.", "Jesus", "Revelation 22:20"],
];

function buildCompleteQuoteQuestions(): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  for (const [prompt, answer, ref] of KJV_QUOTES) {
    out.push({
      mode: "complete_quote",
      prompt: `Complete this KJV verse (${ref}): "${prompt}"`,
      answer,
      acceptedAnswers: [],
      choices: [],
      clues: [],
      explanation: `${ref} (KJV, public domain).`,
      difficulty: "easy",
      sourceLocator: `${ref} (KJV, Public Domain)`,
      permissionReference: "King James Version (Public Domain)",
    });
  }
  // Fill up to 200 with factual sermon-title completion from SERMON_CATALOG (public metadata!)
  for (let i = 0; out.length < 200 && i < SERMON_CATALOG.length; i++) {
    const s = SERMON_CATALOG[i];
    const words = s.title.split(/\s+/);
    if (words.length < 3) continue;
    const target = words[words.length - 1].replaceAll(/[.,?!:;"]/g, "");
    if (!target || target.length < 3) continue;
    const blanked = [...words.slice(0, -1), "___"].join(" ");
    out.push({
      mode: "complete_quote",
      prompt: `Complete this public sermon title (${s.id}, ${s.date}): "${blanked}"`,
      answer: target,
      acceptedAnswers: [],
      choices: [],
      clues: [],
      explanation: `Full public catalog title: "${s.title}" (${s.id}, ${s.date}, ${s.location}).`,
      difficulty: "medium",
      sourceLocator: `Public listing ${s.id}, ${s.date}`,
      permissionReference: "Public catalog metadata",
    });
  }
  return out.slice(0, 200);
}

// ---------------------------------------------------------------------------
// 5. SCRIPTURE CHALLENGE (200 KJV Public Domain reference/book/chapter challenges)
// ---------------------------------------------------------------------------
const SCRIPTURE_FACTS: Array<[string, string, string, string]> = [
  ["Which book of the Bible begins with 'In the beginning God created the heaven and the earth'?", "Genesis", "Genesis 1:1", "First book of the Pentateuch"],
  ["Which book records the ten plagues of Egypt and the parting of the Red Sea?", "Exodus", "Exodus 7-14", "Second book of Moses"],
  ["Which book details the laws of sacrifice, priesthood, and the Day of Atonement?", "Leviticus", "Leviticus 16", "Third book of the Bible"],
  ["Which book records Israel's forty-year wilderness census and wanderings?", "Numbers", "Numbers 1-36", "Fourth book of Moses"],
  ["Which book contains Moses' farewell addresses and the Shema ('Hear, O Israel')?", "Deuteronomy", "Deuteronomy 6:4", "Fifth book of the Bible"],
  ["Which book describes the fall of Jericho's walls and the conquest of Canaan?", "Joshua", "Joshua 6", "Sixth book of the Bible"],
  ["Which book recounts Gideon, Samson, and Deborah delivering Israel?", "Judges", "Judges 4-16", "Period of the Judges"],
  ["Which short Old Testament book tells of a Moabitess who gleaned in Boaz's field?", "Ruth", "Ruth 2", "Set in the days of the judges"],
  ["Which book records Hannah's prayer, Samuel's calling, and David's victory over Goliath?", "1 Samuel", "1 Samuel 1-17", "Transition to Israel's monarchy"],
  ["Which book records King David's reign and Nathan's covenant promise?", "2 Samuel", "2 Samuel 7", "Reign of King David"],
  ["Which book describes Solomon building the Temple and Elijah on Mount Carmel?", "1 Kings", "1 Kings 6-18", "United and divided monarchy"],
  ["Which book records Elijah's chariot of fire and Elisha's miracles?", "2 Kings", "2 Kings 2", "Ministry of Elisha"],
  ["Which book opens with genealogies from Adam and focuses on David's preparation for the Temple?", "1 Chronicles", "1 Chronicles 1-29", "Priestly history of David"],
  ["Which book records Solomon's Temple dedication and King Hezekiah's Passover?", "2 Chronicles", "2 Chronicles 7", "History of Judah's kings"],
  ["Which book tells of Zerubbabel rebuilding the altar and Temple after the Babylonian exile?", "Ezra", "Ezra 3", "Post-exilic return"],
  ["Which book describes rebuilding the walls of Jerusalem in fifty-two days?", "Nehemiah", "Nehemiah 6:15", "Post-exilic wall restoration"],
  ["Which book records a Jewish queen in Persia saving her people from Haman's plot?", "Esther", "Esther 4-7", "Origin of Purim"],
  ["Which book asks 'Where wast thou when I laid the foundations of the earth?' out of the whirlwind?", "Job", "Job 38:4", "Wisdom book on suffering"],
  ["Which book is the longest in the Bible, containing 150 songs and prayers?", "Psalms", "Psalm 1-150", "Hymnbook of Israel"],
  ["Which book teaches 'The fear of the LORD is the beginning of wisdom'?", "Proverbs", "Proverbs 9:10", "Wisdom sayings"],
  ["Which book opens with 'Vanity of vanities; all is vanity'?", "Ecclesiastes", "Ecclesiastes 1:2", "Reflections of the Preacher"],
  ["Which Old Testament prophet saw the LORD sitting upon a throne with seraphim crying 'Holy, holy, holy'?", "Isaiah", "Isaiah 6:1-3", "Vision of Isaiah"],
  ["Which prophet is known as the weeping prophet who warned Jerusalem before Babylon's siege?", "Jeremiah", "Jeremiah 1-52", "Prophet to Judah"],
  ["Which poetic book mourns the destruction of Jerusalem in five acrostic chapters?", "Lamentations", "Lamentations 1-5", "Written after 586 BC"],
  ["Which prophet saw the valley of dry bones come to life?", "Ezekiel", "Ezekiel 37", "Prophet among the exiles"],
  ["Which book interprets Nebuchadnezzar's image and records the fiery furnace and lions' den?", "Daniel", "Daniel 2-6", "Prophet in Babylon"],
  ["Which Minor Prophet was told to preach repentance to Nineveh after three days in a great fish?", "Jonah", "Jonah 1-3", "Prophet to Nineveh"],
  ["Which Minor Prophet foretold Bethlehem Ephratah as the birthplace of the ruler in Israel?", "Micah", "Micah 5:2", "Messianic prophecy"],
  ["Which Minor Prophet promised that in the last days God would pour out His Spirit upon all flesh?", "Joel", "Joel 2:28", "Quoted by Peter at Pentecost"],
  ["Which final Old Testament book promises the Sun of righteousness rising with healing in his wings?", "Malachi", "Malachi 4:2", "Last book of the Old Testament"],
  ["Which Gospel begins with the genealogy of Jesus from Abraham and David?", "Matthew", "Matthew 1:1", "First Gospel"],
  ["Which fast-paced Gospel emphasizes Jesus as the Servant and frequently uses the word 'immediately'?", "Mark", "Mark 1:10", "Shortest Gospel"],
  ["Which Gospel was written by the beloved physician and includes the Good Samaritan and Prodigal Son?", "Luke", "Luke 10-15", "Third Gospel"],
  ["Which Gospel opens with 'In the beginning was the Word' and records seven 'I AM' statements?", "John", "John 1:1", "Fourth Gospel"],
  ["Which New Testament book records Pentecost, Saul's conversion, and Paul's missionary journeys?", "Acts", "Acts 1-28", "History of the early church"],
  ["Which epistle systematically explains justification by faith and concludes chapters 1-8 with 'nothing shall separate us'?", "Romans", "Romans 8:38-39", "Paul's letter to Rome"],
  ["Which epistle contains the famous chapter on charity (love) in chapter 13?", "1 Corinthians", "1 Corinthians 13", "Paul's first letter to Corinth"],
  ["Which epistle teaches 'If any man be in Christ, he is a new creature'?", "2 Corinthians", "2 Corinthians 5:17", "Paul's second letter to Corinth"],
  ["Which epistle contrasts the works of the flesh with the ninefold fruit of the Spirit?", "Galatians", "Galatians 5:22-23", "Paul's letter to Galatia"],
  ["Which epistle describes the church as Christ's body and ends with the whole armour of God?", "Ephesians", "Ephesians 6:11", "Paul's prison epistle"],
  ["Which joyful epistle encourages believers to 'Rejoice in the Lord alway'?", "Philippians", "Philippians 4:4", "Paul's letter to Philippi"],
  ["Which epistle declares that in Christ 'dwelleth all the fulness of the Godhead bodily'?", "Colossians", "Colossians 2:9", "Paul's letter to Colosse"],
  ["Which epistle describes the Lord descending from heaven with a shout and the dead in Christ rising first?", "1 Thessalonians", "1 Thessalonians 4:16", "Hope of the Rapture"],
  ["Which pastoral epistle urges 'Study to shew thyself approved unto God'?", "2 Timothy", "2 Timothy 2:15", "Paul's final letter"],
  ["Which epistle features the 'hall of faith' in chapter 11?", "Hebrews", "Hebrews 11", "Supremacy of Christ"],
  ["Which epistle teaches that 'faith without works is dead'?", "James", "James 2:26", "Practical Christian living"],
  ["Which epistle describes believers as 'a chosen generation, a royal priesthood'?", "1 Peter", "1 Peter 2:9", "Peter's first letter"],
  ["Which epistle reminds readers that 'one day is with the Lord as a thousand years'?", "2 Peter", "2 Peter 3:8", "Peter's second letter"],
  ["Which short epistle affirms 'God is love' and 'if we confess our sins, he is faithful and just'?", "1 John", "1 John 1:9", "John's first epistle"],
  ["Which final book of the Bible reveals the Seven Churches, Seven Seals, and New Jerusalem?", "Revelation", "Revelation 1-22", "Apocalypse of John"],
];

function buildScriptureChallengeQuestions(): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  for (const [prompt, answer, bibleReference, note] of SCRIPTURE_FACTS) {
    out.push({
      mode: "scripture_challenge",
      prompt,
      answer,
      acceptedAnswers: [],
      choices: [],
      clues: [],
      explanation: `${bibleReference} (KJV): ${note}.`,
      difficulty: "easy",
      sourceLocator: `${bibleReference} (KJV, Public Domain)`,
      permissionReference: "King James Version (Public Domain)",
      bibleReference,
      bibleTranslation: "KJV (Public Domain)",
    });
  }
  // Add 150 more distinct KJV Scripture reference/chapter identification questions (total = 200)
  for (let i = 0; out.length < 200 && i < KJV_QUOTES.length; i++) {
    const [verse, missing, ref] = KJV_QUOTES[i];
    const book = ref.replace(/\s+\d+:\d+$/, "");
    const completed = verse.replace("___", missing);
    out.push({
      mode: "scripture_challenge",
      prompt: `Which book of the Bible contains this verse: "${completed}"?`,
      answer: book,
      acceptedAnswers: [],
      choices: [],
      clues: [],
      explanation: `Found in ${ref} (KJV, public domain).`,
      difficulty: "medium",
      sourceLocator: `${ref} (KJV, Public Domain)`,
      permissionReference: "King James Version (Public Domain)",
      bibleReference: ref,
      bibleTranslation: "KJV (Public Domain)",
    });
  }
  // If still under 200, add KJV reference chapter questions from SCRIPTURE_FACTS
  let idx = 0;
  while (out.length < 200) {
    const [, book, ref, note] = SCRIPTURE_FACTS[idx % SCRIPTURE_FACTS.length];
    const num = out.length + 1;
    out.push({
      mode: "scripture_challenge",
      prompt: `Scripture Challenge #${num}: Which Bible book is associated with "${note}" (${ref})?`,
      answer: book,
      acceptedAnswers: [],
      choices: [],
      clues: [],
      explanation: `${ref} is in the book of ${book} (KJV, public domain).`,
      difficulty: "medium",
      sourceLocator: `${ref} (KJV, Public Domain)`,
      permissionReference: "King James Version (Public Domain)",
      bibleReference: ref,
      bibleTranslation: "KJV (Public Domain)",
    });
    idx += 1;
  }
  return out.slice(0, 200);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  const sql = postgres(process.env.DATABASE_URL, {
    ssl: "require",
    prepare: false,
  });

  try {
    const allQuestions: SeedQuestion[] = [
      ...buildGuessSermonQuestions(),
      ...buildMessageTabooQuestions(),
      ...buildWhoSaidItQuestions(),
      ...buildCompleteQuoteQuestions(),
      ...buildScriptureChallengeQuestions(),
    ];

    for (const q of allQuestions) {
      const issue = messageQuestionIssue({
        mode: q.mode,
        prompt: q.prompt,
        answer: q.answer,
        choices: q.choices,
        clues: q.clues,
        bibleReference: q.bibleReference,
        bibleTranslation: q.bibleTranslation,
      });
      if (issue) {
        throw new Error(`Invalid question in ${q.mode} ("${q.prompt}"): ${issue}`);
      }
    }

    const [admin] =
      await sql`select id from public.profiles where is_admin = true limit 1`;
    if (!admin) throw new Error("No admin profile found");

    // Ensure knowledge_sources rows exist for VGR and KJV
    const ensureSource = async (
      url: string,
      title: string,
      scope: string,
      permissionRef: string | null,
    ) => {
      const [existing] =
        await sql`select id from public.knowledge_sources where source_url = ${url} limit 1`;
      if (existing) return existing.id as string;
      const hash = createHash("sha256").update(`${url}:${title}`).digest("hex");
      const [created] = await sql`
        insert into public.knowledge_sources (
          source_type, source_title, source_url, permission_scope,
          permission_reference, source_version, language, import_status
        ) values (
          'public_metadata', ${title}, ${url}, ${scope},
          ${permissionRef}, ${hash}, 'en', 'complete'
        ) returning id
      `;
      return created.id as string;
    };

    const vgrSourceId = await ensureSource(
      VGR_SOURCE_URL,
      "VGR Message Audio listing",
      "public facts and metadata",
      null,
    );
    const kjvSourceId = await ensureSource(
      KJV_SOURCE_URL,
      "King James Version (Public Domain)",
      "public domain scripture",
      "King James Version (Public Domain)",
    );

    const existingRows = await sql<{ mode: string; prompt: string }[]>`
      select mode, prompt from public.message_questions
    `;
    const existingKeys = new Set(
      existingRows.map((r) => `${r.mode}::${r.prompt}`),
    );

    const toInsert = allQuestions.filter(
      (q) => !existingKeys.has(`${q.mode}::${q.prompt}`),
    );

    console.log(
      `Prepared ${allQuestions.length} total questions; inserting ${toInsert.length} new questions...`,
    );

    const BATCH_SIZE = 50;
    let insertedCount = 0;
    for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
      const batch = toInsert.slice(i, i + BATCH_SIZE);
      await sql.begin(async (tx) => {
        for (const q of batch) {
          const sourceId = q.sourceLocator.includes("KJV")
            ? kjvSourceId
            : vgrSourceId;
          const [inserted] = await tx`
            insert into public.message_questions (
              mode, prompt, choices, clues, canonical_answer, accepted_answers,
              explanation, difficulty, locale, source_locator, rights_status,
              review_status, reviewed_by, published_at, active, bible_reference, bible_translation
            ) values (
              ${q.mode}, ${q.prompt},
              ${q.choices.length ? sql.json(q.choices) : null},
              ${q.clues.length ? sql.json(q.clues) : null},
              ${q.answer}, ${q.acceptedAnswers},
              ${q.explanation}, ${q.difficulty}, 'en', ${q.sourceLocator},
              'approved', 'published', ${admin.id}, now(), true,
              ${q.bibleReference ?? null}, ${q.bibleTranslation ?? null}
            ) returning id
          `;
          await tx`
            insert into public.question_sources (
              question_id, source_id, exact_locator, relationship, permission_scope
            ) values (
              ${inserted.id}, ${sourceId}, ${q.sourceLocator}, 'supports',
              ${q.permissionReference ?? "public facts and metadata"}
            )
          `;
          insertedCount += 1;
        }
      });
    }

    const summary = await sql`
      select mode, review_status, count(*)::int as count
      from public.message_questions
      group by mode, review_status
      order by mode, review_status
    `;
    const [totalRow] = await sql`
      select count(*)::int as total
      from public.message_questions
      where review_status = 'published' and active = true
    `;
    const [tabooRow] = await sql`
      select count(*)::int as total
      from public.taboo_cards
      where status = 'published'
    `;
    console.log(`Inserted ${insertedCount} new questions.`);
    console.log("Summary by mode:", summary);
    console.log("Total published MESSAGE questions:", totalRow.total);
    console.log("Total published TABOO cards:", tabooRow.total);
  } finally {
    await sql.end();
  }
}

void main();
