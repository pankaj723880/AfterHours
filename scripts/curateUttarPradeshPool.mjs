import fs from 'fs';

const CANDIDATES = [
  // 1-15: Bhojpuri & Purvanchal
  { title: "Lollypop Lagelu", artist: "Pawan Singh", q: "Lollypop Lageli Pawan Singh official" },
  { title: "Kamariya Patre Patre", artist: "Pawan Singh, Shilpi Raj", q: "Kamariya Patre Patre Pawan Singh Shilpi Raj official" },
  { title: "Saj Ke Sawar Ke", artist: "Khesari Lal Yadav, Priyanka Singh", q: "Saj Ke Sawar Ke Khesari Lal Yadav Priyanka Singh" },
  { title: "Thik Hai", artist: "Khesari Lal Yadav", q: "Thik Hai Nun Roti Khayenge Khesari Lal Yadav" },
  { title: "Rinkiya Ke Papa", artist: "Manoj Tiwari", q: "Chat Deni Maar Deli Manoj Tiwari" },
  { title: "Chhalakata Hamro Jawaniya", artist: "Pawan Singh, Priyanka Singh", q: "Chhalakata Hamro Jawaniya Pawan Singh" },
  { title: "Raja Ji Ke Dilwa", artist: "Shilpi Raj", q: "Raja Ji Ke Dilwa Shilpi Raj" },
  { title: "Hari Hari Odhani", artist: "Pawan Singh, Anupama Yadav", q: "Hari Hari Odhani Pawan Singh Anupama Yadav" },
  { title: "Nathuniya", artist: "Khesari Lal Yadav, Priyanka Singh", q: "Nathuniya Khesari Lal Yadav Priyanka Singh" },
  { title: "Pagal Banaibe", artist: "Khesari Lal Yadav, Kajal Raghwani", q: "Pagal Banaibe Khesari Lal Yadav" },
  { title: "Dhibri Me Rahue Na Tel", artist: "Pawan Singh", q: "Dhibri Me Rahue Na Tel Pawan Singh" },
  { title: "Lal Ghaghra", artist: "Pawan Singh, Shilpi Raj", q: "Lal Ghaghra Pawan Singh Shilpi Raj" },
  { title: "Piyawa Se Pahile", artist: "Ritesh Pandey", q: "Piyawa Se Pahile Ritesh Pandey" },
  { title: "Hello Koun", artist: "Ritesh Pandey, Sneh Upadhya", q: "Hello Koun Ritesh Pandey Sneh Upadhya" },
  { title: "Bhojpuriya Jawan", artist: "Pawan Singh", q: "Bhojpuriya Jawan Pawan Singh" },

  // 16-25: Awadhi, Braj, Varanasi, Cultural
  { title: "Khaike Paan Banaras Wala", artist: "Kishore Kumar", q: "Khaike Paan Banaras Wala Amitabh Bachchan Kishore Kumar" },
  { title: "Banarasiya", artist: "Shreya Ghoshal", q: "Banarasiya Raanjhanaa Shreya Ghoshal" },
  { title: "Raanjhanaa Hua Mai Tera", artist: "Jaswinder Singh, Shiraz Uppal", q: "Raanjhanaa Hua Mai Tera title track" },
  { title: "Rang Barse Bheege Chunarwali", artist: "Amitabh Bachchan", q: "Rang Barse Silsila Amitabh Bachchan" },
  { title: "Mohe Rang Do Laal", artist: "Shreya Ghoshal, Pandit Birju Maharaj", q: "Mohe Rang Do Laal Bajirao Mastani Shreya Ghoshal" },
  { title: "Didi Tera Devar Deewana", artist: "Lata Mangeshkar, S.P. Balasubrahmanyam", q: "Didi Tera Devar Deewana Hum Aapke Hain Koun" },
  { title: "Kajra Mohabbat Wala", artist: "Asha Bhosle, Shamshad Begum", q: "Kajra Mohabbat Wala Asha Bhosle Shamshad Begum" },
  { title: "Sasural Genda Phool", artist: "Rekha Bhardwaj", q: "Genda Phool Delhi 6 Rekha Bhardwaj" },
  { title: "Chalat Musafir Moh Liyo Re", artist: "Manna Dey", q: "Chalat Musafir Moh Liyo Re Teesri Kasam Manna Dey" },
  { title: "Radha Kaise Na Jale", artist: "Asha Bhosle, Udit Narayan", q: "Radha Kaise Na Jale Lagaan" },

  // 26-32: Devotional (Ayodhya, Mathura, Kashi)
  { title: "Shree Hanuman Chalisa", artist: "Hariharan, Gulshan Kumar", q: "Shree Hanuman Chalisa Gulshan Kumar Hariharan" },
  { title: "Mere Ghar Ram Aaye Hain", artist: "Jubin Nautiyal", q: "Mere Ghar Ram Aaye Hain Jubin Nautiyal" },
  { title: "Shri Krishna Govind Hare Murari", artist: "Jubin Nautiyal", q: "Shri Krishna Govind Hare Murari Jubin Nautiyal" },
  { title: "Ram Siya Ram", artist: "Sachet Tandon, Parampara Tandon", q: "Ram Siya Ram Adipurush Sachet Tandon" },
  { title: "Har Har Shambhu Shiv Mahadeva", artist: "Abhilipsa Panda, Jeetu Sharma", q: "Har Har Shambhu Shiv Mahadeva Abhilipsa Panda" },
  { title: "Radhe Radhe Radhe Shyam", artist: "Vikram Hazra", q: "Radhe Radhe Radhe Shyam Vikram Hazra" },
  { title: "Mangal Bhavan Amangal Hari", artist: "Ravindra Jain", q: "Mangal Bhavan Amangal Hari Ravindra Jain Ramayan" },

  // 33-50: Bollywood & Hit Music Curated for UP
  { title: "Kesariya", artist: "Arijit Singh, Pritam", q: "Kesariya Brahmastra Arijit Singh" },
  { title: "Tum Hi Ho", artist: "Arijit Singh, Mithoon", q: "Tum Hi Ho Aashiqui 2 Arijit Singh" },
  { title: "Chaleya", artist: "Arijit Singh, Shilpa Rao", q: "Chaleya Jawan Arijit Singh Shah Rukh Khan" },
  { title: "Satranga", artist: "Arijit Singh, Shreyas Puranik", q: "Satranga Animal Arijit Singh" },
  { title: "Pehle Bhi Main", artist: "Vishal Mishra", q: "Pehle Bhi Main Animal Vishal Mishra" },
  { title: "Raataan Lambiyan", artist: "Jubin Nautiyal, Asees Kaur", q: "Raataan Lambiyan Shershaah Jubin Nautiyal" },
  { title: "Hawayein", artist: "Arijit Singh, Pritam", q: "Hawayein Jab Harry Met Sejal Arijit Singh" },
  { title: "Channa Mereya", artist: "Arijit Singh, Pritam", q: "Channa Mereya Ae Dil Hai Mushkil Arijit Singh" },
  { title: "Agar Tum Saath Ho", artist: "Alka Yagnik, Arijit Singh", q: "Agar Tum Saath Ho Tamasha" },
  { title: "Heeriye", artist: "Jasleen Royal, Arijit Singh", q: "Heeriye Jasleen Royal Arijit Singh" },
  { title: "Apna Bana Le", artist: "Arijit Singh, Sachin-Jigar", q: "Apna Bana Le Bhediya Arijit Singh" },
  { title: "O Maahi", artist: "Arijit Singh, Pritam", q: "O Maahi Dunki Arijit Singh Shah Rukh Khan" },
  { title: "Lut Gaye", artist: "Jubin Nautiyal, Tanishk Bagchi", q: "Lut Gaye Emraan Hashmi Jubin Nautiyal" },
  { title: "Bekhayali", artist: "Sachet Tandon", q: "Bekhayali Kabir Singh Shahid Kapoor" },
  { title: "Dil Diyan Gallan", artist: "Atif Aslam, Vishal-Shekhar", q: "Dil Diyan Gallan Tiger Zinda Hai Atif Aslam" },
  { title: "Mast Magan", artist: "Arijit Singh, Chinmayi", q: "Mast Magan 2 States Arijit Singh" },
  { title: "Kun Faya Kun", artist: "A.R. Rahman, Mohit Chauhan", q: "Kun Faya Kun Rockstar A R Rahman" },
  { title: "Kabira", artist: "Tochi Raina, Rekha Bhardwaj", q: "Kabira Yeh Jawaani Hai Deewani Ranbir Kapoor" }
];

async function verifyVideo(vid) {
  if (!vid || typeof vid !== 'string' || vid.length !== 11) return null;
  let imgRes;
  try {
    imgRes = await fetch(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
    if (imgRes.status !== 200) return null;
    const buf = await imgRes.arrayBuffer();
    if (buf.byteLength <= 1500) return null; // grey unavailable image
  } catch {
    return null;
  }

  let oData;
  try {
    const oRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`);
    if (oRes.status !== 200) return null;
    oData = await oRes.json();
  } catch {
    return null;
  }

  return { vid, ytTitle: oData.title, ytAuthor: oData.author_name };
}

async function searchTrack(query) {
  try {
    const res = await fetch(`http://localhost:5000/api/search?q=${encodeURIComponent(query)}&limit=5`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.items || data.results || [];
  } catch {
    return [];
  }
}

async function main() {
  console.log(`Starting curation of ${CANDIDATES.length} Uttar Pradesh tracks...`);
  const finalTracks = [];
  const usedVids = new Set();

  for (let i = 0; i < CANDIDATES.length; i++) {
    const c = CANDIDATES[i];
    console.log(`\n[${i + 1}/${CANDIDATES.length}] Searching for "${c.title}" by "${c.artist}"...`);
    const results = await searchTrack(c.q);
    
    let matched = null;
    for (const item of results) {
      const vid = item.id?.videoId || item.videoId || item.id;
      if (!vid || usedVids.has(vid)) continue;
      const vResult = await verifyVideo(vid);
      if (vResult) {
        matched = vResult;
        break;
      }
    }

    if (matched) {
      usedVids.add(matched.vid);
      let lang = 'Hindi';
      if (i < 15) lang = 'Bhojpuri';
      else if (i < 25) lang = 'Awadhi / Braj / Hindi';
      else if (i < 32) lang = 'Bhakti / Devotional';

      finalTracks.push({
        id: matched.vid,
        videoId: matched.vid,
        youtubeId: matched.vid,
        title: c.title,
        artist: c.artist,
        channel: c.artist,
        state: 'Uttar Pradesh',
        language: lang,
        thumbnail: `https://i.ytimg.com/vi/${matched.vid}/hqdefault.jpg`,
        poolIndex: i,
        ytTitle: matched.ytTitle,
        ytAuthor: matched.ytAuthor
      });
      console.log(`  -> MATCHED: [${matched.vid}] "${matched.ytTitle}" by "${matched.ytAuthor}"`);
    } else {
      console.error(`  -> FAILED to find verified video for "${c.title}"!`);
    }
  }

  fs.writeFileSync('scripts/verified_up_tracks.json', JSON.stringify(finalTracks, null, 2), 'utf8');
  console.log(`\nSuccessfully verified and saved ${finalTracks.length} / ${CANDIDATES.length} tracks to scripts/verified_up_tracks.json!`);
}

main().catch(console.error);
