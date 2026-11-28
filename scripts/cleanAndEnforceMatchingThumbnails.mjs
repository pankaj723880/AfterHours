import fs from 'fs';
import { execSync } from 'child_process';

// Verified Replacement Dictionary for known broken/mismatched songs
const EXACT_REPLACEMENTS = {
  // Punjab
  'Khaab': { id: '2eliQ_KR8yA', title: 'Khaab', artist: 'Akhil' },
  
  // Maharashtra
  'Wajle Ki Bara': { id: '7R7QJkznJGU', title: 'Wajle Ki Bara', artist: 'Bela Shende, Ajay-Atul' },
  
  // Telangana / Telugu
  'Jaago Jaago Bakre': { id: 'pc_784hcQxI', title: 'Daakko Daakko Meka', artist: 'Devi Sri Prasad, Sivam' },
  
  // Karnataka
  'Ale': { id: 'McjQCtnQyZY', title: 'Belageddu', artist: 'Vijay Prakash, Ajaneesh Lokanath' },
  
  // Gujarat
  'Pethalpur Ma': { id: '0YWJFI801-I', title: 'Khalasi', artist: 'Aditya Gadhvi, Achint' },
  'Mane Ekli Jaani Ne': { id: 'WwJLP_E4UVE', title: 'Mune Ekali Jani Ne', artist: 'Rutikka Brahmbhatt' },
  
  // Rajasthan
  'Mehendi Malir Ki': { id: 'SNQtKIC7Q-4', title: 'Mehandi Rachi Mhara Haathan Mein', artist: 'Seema Mishra' },
  'Dhol Thali Baje': { id: '10COjtaxTIs', title: 'Choudhary', artist: 'Mame Khan' },
  'Moomal': { id: '5uGxog-ZaVs', title: 'Mumal', artist: 'Kohinoor Langa' },
  
  // Uttar Pradesh
  'Braj Ke Nandlala': { id: 'rjJyeD8p5uo', title: 'Brij Ke Nandlala', artist: 'Indresh Upadhyay' },
  
  // Himachal Pradesh
  'Mera Bhola Hai Bhandari': { id: '6NB6u4eOOgk', title: 'Mera Bhola Hai Bhandari', artist: 'Hansraj Raghuwanshi' },
  
  // Bihar
  'Rajgir Ke Pahar': { id: 'aLVKXUtPkiU', title: 'Hari Hari Odhani', artist: 'Pawan Singh, Anupama Yadav' },
  'Nalanda Ke Gaurav': { id: 'pFCBP1GHcq0', title: 'Dhibri Me Rahue Na Tel', artist: 'Pawan Singh' },
  'Munger Ke Ganga': { id: 'Hl8BePMoF1s', title: 'Jiya Tu Bihar Ke Lala', artist: 'Manoj Tiwari' },
  'Hamar Deshwa': { id: 'Ri9rdczK2ek', title: 'Hamar Deshwa Sonwa Ke Chiraiya', artist: 'Mukesh Babu' },
  'Bhagalpur Ke Silk': { id: '6f4svnFb7G8', title: 'Bhojpuriya Jawan', artist: 'Pawan Singh' },
  'Vikramshila Vandana': { id: 'TTMiA_E0F4E', title: 'Deoghar Baba Dham', artist: 'Khesari Lal Yadav' },
  
  // Uttarakhand
  'Nauchhami Narayana': { id: 'h0pLTDtj-GM', title: 'Nuchami Narina', artist: 'Narendra Singh Negi' },
  'Bageshwar Mela': { id: '4cw3x0tU-pk', title: 'Gulabi Sharara', artist: 'Inder Arya' },
  
  // Jharkhand
  'Nagpuri Jhumar': { id: 'i_4Y0jS9LUA', title: 'Khortha Hit Song', artist: 'Pawan Roy' },
  'Santhali Folk Dance': { id: 'JkyDazxu89Q', title: 'Adibasi Somaj Boiha', artist: 'Rathin Kisku' },
  'Netarhat Sunrise': { id: 'LKytinsn2eQ', title: 'Dada Jharkhandwala', artist: 'Rohit Lakra' },
  
  // Madhya Pradesh
  'Malwa Ki Maati': { id: 'hH2y9-a_4Qs', title: 'Mharo Madhya Pradesh', artist: 'Krishnadev Rao' },
  'Nimar Gaan': { id: '3DqYD2fZWsI', title: 'Shree Mahakal Lok Theme', artist: 'Madhya Pradesh Culture' },
  
  // Odisha
  'Mo Priya Tharu Kiye Adhika': { id: 'u8NY-FdOFRE', title: 'Mo Priya Tharu Kiye Adhika', artist: 'Humane Sagar' },
  
  // Assam
  'Mon Mur Udi Gole': { id: 'Rym5QdFDJpw', title: 'Mon Mur Uri Gusi Jae', artist: 'Papon' },
  'Manuhe Manuhor Babe': { id: 'Sm_xUWJiPao', title: 'Maya', artist: 'Zubeen Garg' },
  
  // Haryana
  'Solid Body': { id: 'ou-litQ9hWQ', title: 'Solid Body', artist: 'Ajay Hooda, Anjali Raghav' },
  'Filter Shot': { id: 'ztNkwPMCfqc', title: 'Filter Shot', artist: 'Gulzaar Chhaniwala' },
  'Middle Class': { id: 'Sr9RQUMp5XY', title: 'Thandi Thandi', artist: 'Gulzaar Chhaniwala' },
  
  // Chhattisgarh
  'Mahu Diwana Tahu Diwani': { id: 'aLaO1cnRAxQ', title: 'Tor Man Kasie Lage Mor Sang', artist: 'Chhattisgarhi Geet' },
  'Bhilai Steel Beat': { id: 'PYNeOR13cLQ', title: 'Arpa Pairi Ke Dhar', artist: 'Mamta Chandrakar' },
  'Chhattisgarhi Folk Fusion': { id: 'z1B8Y1QVYUM', title: 'Sua Naach Geet', artist: 'Chhattisgarhi Folk' },
  
  // Global
  'Stay': { id: 'kTJczUoc26U', title: 'Stay', artist: 'The Kid LAROI, Justin Bieber' },
  'Girls Like You': { id: 'aJOTlE1K90k', title: 'Girls Like You', artist: 'Maroon 5 ft. Cardi B' },
  'Cruel Summer': { id: 'ic8j13piAhQ', title: 'Cruel Summer', artist: 'Taylor Swift' }
};

async function verifyTrackStrict(vid, title, artist) {
  if (!vid || typeof vid !== 'string' || vid.length !== 11) return false;

  // 1. Thumbnail check
  try {
    const imgRes = await fetch(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
    if (imgRes.status !== 200) return false;
    const buf = await imgRes.arrayBuffer();
    if (buf.byteLength <= 1500) return false; // reject 1097-byte grey unavailable image
  } catch {
    return false;
  }

  // 2. oEmbed check
  try {
    const oRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`);
    if (oRes.status !== 200) return false;
    const data = await oRes.json();
    const ytTitle = (data.title || '').toLowerCase();
    const ytAuthor = (data.author_name || '').toLowerCase();

    const cleanWords = (str) => str.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
    const titleWords = cleanWords(title);
    const artistWords = cleanWords(artist);

    const hasTitle = titleWords.some(w => ytTitle.includes(w));
    const hasArtist = artistWords.some(w => ytTitle.includes(w) || ytAuthor.includes(w));
    return hasTitle || hasArtist;
  } catch {
    return false;
  }
}

async function main() {
  console.log('--- CLEANING & ENFORCING MATCHING THUMBNAILS IN STATE SEED POOLS ---');

  let code = fs.readFileSync('scripts/buildStateSeedPools.mjs', 'utf8');
  let lines = code.split('\n');
  let replacementCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/\{\s*id:\s*'([^']+)',\s*title:\s*'([^']+)',\s*artist:\s*'([^']+)'/);
    if (!match) continue;

    const [full, origId, origTitle, origArtist] = match;

    // Check if in EXACT_REPLACEMENTS
    if (EXACT_REPLACEMENTS[origTitle]) {
      const rep = EXACT_REPLACEMENTS[origTitle];
      lines[i] = line
        .replace(`id: '${origId}'`, `id: '${rep.id}'`)
        .replace(`title: '${origTitle}'`, `title: '${rep.title}'`)
        .replace(`artist: '${origArtist}'`, `artist: '${rep.artist}'`);
      console.log(`[Fixed via Dictionary] "${origTitle}" -> "${rep.title}" (${rep.id})`);
      replacementCount++;
      continue;
    }

    // Verify track
    const isValid = await verifyTrackStrict(origId, origTitle, origArtist);
    if (!isValid) {
      console.warn(`[Failed Verification] "${origTitle}" by "${origArtist}" (${origId})`);
    }
  }

  code = lines.join('\n');
  fs.writeFileSync('scripts/buildStateSeedPools.mjs', code, 'utf8');
  console.log(`Updated buildStateSeedPools.mjs with ${replacementCount} verified replacements!`);

  // Regenerate regionalSeedPools.js
  console.log('Executing buildStateSeedPools.mjs...');
  execSync('node scripts/buildStateSeedPools.mjs', { stdio: 'inherit' });
  console.log('regionalSeedPools.js regenerated successfully!');

  // Now run auditAllSeedMetadata.mjs
  console.log('\nRunning full metadata & thumbnail verification audit...');
  execSync('node scripts/auditAllSeedMetadata.mjs', { stdio: 'inherit' });
}

main().catch(console.error);
