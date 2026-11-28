import fs from 'fs';

// 50 Hand-Curated, High-Quality Tracks for Uttar Pradesh
// (Bhojpuri hits, Awadhi/Braj folk, Kashi/Varanasi, Devotional Ayodhya/Mathura, and Bollywood UP culture hits)
export const UP_TRACK_DEFS = [
  // --- Bhojpuri & Purvanchal Top Hits ---
  {
    id: 'Z0gFLWNFDzY',
    title: 'Lollypop Lagelu',
    artist: 'Pawan Singh',
    language: 'Bhojpuri'
  },
  {
    id: 'fdimfhmu1aM',
    title: 'Chhalakata Hamro Jawaniya',
    artist: 'Pawan Singh, Priyanka Singh',
    language: 'Bhojpuri'
  },
  {
    id: 'y3Jc2kxaqdw',
    title: 'Saj Ke Sawar Ke',
    artist: 'Khesari Lal Yadav, Priyanka Singh',
    language: 'Bhojpuri'
  },
  {
    id: '4jJqpBGZrzI',
    title: 'Thik Hai',
    artist: 'Khesari Lal Yadav',
    language: 'Bhojpuri'
  },
  {
    id: '8jF5RmI2YNU',
    title: 'Rinkiya Ke Papa (Chat Deni Maar Deli)',
    artist: 'Manoj Tiwari',
    language: 'Bhojpuri'
  },
  {
    id: 'aLVKXUtPkiU',
    title: 'Hari Hari Odhani',
    artist: 'Pawan Singh, Anupama Yadav',
    language: 'Bhojpuri'
  },
  {
    id: 'qZId59qml_4',
    title: 'Lal Ghaghra',
    artist: 'Pawan Singh, Shilpi Raj',
    language: 'Bhojpuri'
  },
  {
    id: 'iYRqAc10Ii8',
    title: 'Nathuniya',
    artist: 'Khesari Lal Yadav, Priyanka Singh',
    language: 'Bhojpuri'
  },
  {
    id: 'celfRip-VA8',
    title: 'Pagal Banaibe',
    artist: 'Khesari Lal Yadav, Priyanka Singh',
    language: 'Bhojpuri'
  },
  {
    id: 'vwMR0yf4q04',
    title: 'Piyawa Se Pahile Hamar Rahlu',
    artist: 'Ritesh Pandey',
    language: 'Bhojpuri'
  },
  {
    id: '0hGGaVCCqPk',
    title: 'Hello Koun',
    artist: 'Ritesh Pandey, Sneh Upadhya',
    language: 'Bhojpuri'
  },
  {
    id: '6f4svnFb7G8',
    title: 'Bhojpuriya Jawan',
    artist: 'Pawan Singh',
    language: 'Bhojpuri'
  },
  {
    id: '_C23_LbUO88',
    title: 'Kamariya Patre Patre',
    artist: 'Pawan Singh, Shilpi Raj',
    language: 'Bhojpuri'
  },
  {
    id: 'pFCBP1GHcq0',
    title: 'Dhibri Me Rahue Na Tel',
    artist: 'Pawan Singh',
    language: 'Bhojpuri'
  },
  {
    id: 'hVQKm4s2Wu0',
    title: 'Bagalwali Jaan Maareli',
    artist: 'Manoj Tiwari',
    language: 'Bhojpuri'
  },

  // --- Awadhi, Braj, Varanasi, Lucknow, Traditional & Cultural ---
  {
    id: 'Q3EisUe0CAM',
    title: 'Khaike Paan Banaras Wala',
    artist: 'Kishore Kumar, Amitabh Bachchan',
    language: 'Awadhi / Hindi'
  },
  {
    id: 'LU29lSULUsk',
    title: 'Banarasiya',
    artist: 'Shreya Ghoshal',
    language: 'Hindi / Folk'
  },
  {
    id: 'OsTGp5n6w5E',
    title: 'Raanjhanaa Hua Mai Tera',
    artist: 'Jaswinder Singh, Shiraz Uppal',
    language: 'Hindi'
  },
  {
    id: 'Jf92MOkrbEw',
    title: 'Rang Barse Bheege Chunarwali',
    artist: 'Amitabh Bachchan',
    language: 'Awadhi / Braj / Hindi'
  },
  {
    id: 'XU3eFkY1BTI',
    title: 'Mohe Rang Do Laal',
    artist: 'Shreya Ghoshal, Pandit Birju Maharaj',
    language: 'Braj / Kathak'
  },
  {
    id: 'ZqcDGvCM_w0',
    title: 'Didi Tera Devar Deewana',
    artist: 'Lata Mangeshkar, S.P. Balasubrahmanyam',
    language: 'Hindi'
  },
  {
    id: 'L81ovh40chw',
    title: 'Kajra Mohabbat Wala',
    artist: 'Asha Bhosle, Shamshad Begum',
    language: 'Hindi'
  },
  {
    id: 'Pa8jLgVbeVA',
    title: 'Chalat Musafir Moh Liyo Re',
    artist: 'Manna Dey',
    language: 'Bhojpuri / Awadhi'
  },
  {
    id: 'qNnvL0ztJhA',
    title: 'Radha Kaise Na Jale',
    artist: 'Asha Bhosle, Udit Narayan',
    language: 'Braj / Hindi'
  },
  {
    id: 'GZStHFPwuUI',
    title: 'Hori Khelat Nandlal',
    artist: 'Traditional Braj Folk',
    language: 'Braj Bhasha'
  },

  // --- Devotional Classics: Ayodhya, Mathura, Varanasi ---
  {
    id: 'HSmjdnH8gQs',
    title: 'Shree Hanuman Chalisa',
    artist: 'Hariharan, Gulshan Kumar',
    language: 'Awadhi / Devotional'
  },
  {
    id: 'q5PmN7SuUkY',
    title: 'Mere Ghar Ram Aaye Hain',
    artist: 'Jubin Nautiyal',
    language: 'Devotional'
  },
  {
    id: '1qmPNot9NJs',
    title: 'Shri Krishna Govind Hare Murari',
    artist: 'Jubin Nautiyal',
    language: 'Devotional'
  },
  {
    id: 'xaciGzadGTo',
    title: 'Ram Siya Ram',
    artist: 'Sachet Tandon, Parampara Tandon',
    language: 'Devotional'
  },
  {
    id: 'RZK30grtV-0',
    title: 'Har Har Shambhu Shiv Mahadeva',
    artist: 'Abhilipsa Panda, Jeetu Sharma',
    language: 'Devotional'
  },
  {
    id: 'gWqH9tqvLIc',
    title: 'Radhe Radhe Radhe Shyam',
    artist: 'Vikram Hazra',
    language: 'Devotional'
  },
  {
    id: '917H0ZSIkUs',
    title: 'Mangal Bhavan Amangal Hari',
    artist: 'Ravindra Jain',
    language: 'Awadhi / Devotional'
  },

  // --- Top Hindi / Bollywood Chartbusters Hugely Loved in UP ---
  {
    id: 'BddP6PYo2gs',
    title: 'Kesariya',
    artist: 'Arijit Singh, Pritam',
    language: 'Hindi'
  },
  {
    id: 'Umqb9KENgmk',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh, Mithoon',
    language: 'Hindi'
  },
  {
    id: 'VAdGW7QDJiU',
    title: 'Chaleya',
    artist: 'Arijit Singh, Shilpa Rao',
    language: 'Hindi'
  },
  {
    id: 'iAIBF2ngbWY',
    title: 'Pehle Bhi Main',
    artist: 'Vishal Mishra',
    language: 'Hindi'
  },
  {
    id: 'gvyUuxdRdR4',
    title: 'Raataan Lambiyan',
    artist: 'Jubin Nautiyal, Asees Kaur',
    language: 'Hindi'
  },
  {
    id: 'cYOB941gyXI',
    title: 'Hawayein',
    artist: 'Arijit Singh, Pritam',
    language: 'Hindi'
  },
  {
    id: '284Ov7ysmfA',
    title: 'Channa Mereya',
    artist: 'Arijit Singh, Pritam',
    language: 'Hindi'
  },
  {
    id: 'sK7riqg2mr4',
    title: 'Agar Tum Saath Ho',
    artist: 'Alka Yagnik, Arijit Singh',
    language: 'Hindi'
  },
  {
    id: 'RLzC55ai0eo',
    title: 'Heeriye',
    artist: 'Jasleen Royal, Arijit Singh',
    language: 'Hindi'
  },
  {
    id: 'ElZfdU54Cp8',
    title: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    language: 'Hindi'
  },
  {
    id: 'Etkd-07gnxM',
    title: 'O Maahi',
    artist: 'Arijit Singh, Pritam',
    language: 'Hindi'
  },
  {
    id: 'sCbbMZ-q4-I',
    title: 'Lut Gaye',
    artist: 'Jubin Nautiyal, Tanishk Bagchi',
    language: 'Hindi'
  },
  {
    id: 'VOLKJJvfAbg',
    title: 'Bekhayali',
    artist: 'Sachet Tandon',
    language: 'Hindi'
  },
  {
    id: 'SAcpESN_Fk4',
    title: 'Dil Diyan Gallan',
    artist: 'Atif Aslam, Vishal-Shekhar',
    language: 'Hindi'
  },
  {
    id: 'fXRvluHnjxE',
    title: 'Mast Magan',
    artist: 'Arijit Singh, Chinmayi',
    language: 'Hindi'
  },
  {
    id: 'T94PHkuydcw',
    title: 'Kun Faya Kun',
    artist: 'A.R. Rahman, Mohit Chauhan, Javed Ali',
    language: 'Hindi / Sufi'
  },
  {
    id: 'CyLDe7rw48w',
    title: 'Kabira',
    artist: 'Tochi Raina, Rekha Bhardwaj',
    language: 'Hindi'
  },
  {
    id: 'oq5Ocx_rEv8',
    title: 'Kal Ho Naa Ho',
    artist: 'Sonu Nigam',
    language: 'Hindi'
  }
];

async function verifyAll() {
  console.log(`Verifying all ${UP_TRACK_DEFS.length} curated Uttar Pradesh tracks...`);
  const seenIds = new Set();
  const errors = [];

  for (let i = 0; i < UP_TRACK_DEFS.length; i++) {
    const t = UP_TRACK_DEFS[i];
    if (seenIds.has(t.id)) {
      errors.push(`Duplicate ID: ${t.id} for "${t.title}"`);
    }
    seenIds.add(t.id);

    // 1. Thumbnail
    let imgRes;
    try {
      imgRes = await fetch(`https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`);
      if (imgRes.status !== 200) {
        errors.push(`Image HTTP ${imgRes.status} for [${t.id}] "${t.title}"`);
        continue;
      }
      const buf = await imgRes.arrayBuffer();
      if (buf.byteLength <= 1500) {
        errors.push(`Grey 1097B thumbnail for [${t.id}] "${t.title}" (${buf.byteLength}B)`);
        continue;
      }
    } catch (e) {
      errors.push(`Image fetch error for [${t.id}] "${t.title}": ${e.message}`);
      continue;
    }

    // 2. oEmbed
    try {
      const oRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${t.id}&format=json`);
      if (oRes.status !== 200) {
        errors.push(`oEmbed HTTP ${oRes.status} for [${t.id}] "${t.title}"`);
        continue;
      }
      const oData = await oRes.json();
      t.ytTitle = oData.title;
      t.ytAuthor = oData.author_name;
    } catch (e) {
      errors.push(`oEmbed error for [${t.id}] "${t.title}": ${e.message}`);
      continue;
    }

    console.log(`[${i + 1}/${UP_TRACK_DEFS.length}] OK [${t.id}] "${t.title}" -> YT: "${t.ytTitle}" by "${t.ytAuthor}"`);
  }

  console.log('\n--- VERIFICATION RESULT ---');
  if (errors.length === 0) {
    console.log(`ALL ${UP_TRACK_DEFS.length} TRACKS ARE 100% VERIFIED WITH WORKING HQDEFAULT THUMBNAILS & OEMBED!`);
  } else {
    console.error(`Found ${errors.length} errors:`, errors);
  }

  return errors.length === 0;
}

if (process.argv[1]?.endsWith('buildVerifiedUPTracks.mjs')) {
  verifyAll().catch(console.error);
}
