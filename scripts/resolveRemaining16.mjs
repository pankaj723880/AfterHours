import fs from 'fs';

const targets = [
  { key: 'Indori Poha Geet', fallbackId: '5tZKyk5Bne4', query: 'MP Ajab Hai Gajab Hai official song' },
  { key: 'Sanchi Stupa Peace', fallbackId: 'nxenv0U0D68', query: 'Buddham Saranam Gacchami' },
  { key: 'Rangabati Sambalpuri', fallbackId: 'IU340-JBKA4', query: 'Rangabati Coke Studio Bharat' },
  { key: 'Dalkhai Re', fallbackId: 'IU340-JBKA4', query: 'Dalkhai Re Sambalpuri' },
  { key: 'Tate Ghei Jibi Ratha', fallbackId: 'gWqH9tqvLIc', query: 'Bhikari Bal Tate Ghei Jibi Ratha' },
  { key: 'Chaka Akhi Sabu Dekhuchi', fallbackId: 'lut2xNUhNwg', query: 'Namita Agrawal Chaka Akhi' },
  { key: 'Chilika Lake Melody', fallbackId: 'IU340-JBKA4', query: 'Akshaya Mohanty Jajabara' },
  { key: 'Bande Utkala Janani', fallbackId: 'IU340-JBKA4', query: 'Bande Utkala Janani state song' },
  { key: 'Mon Mur Udi Gole', fallbackId: 'zXLgYBSdv74', query: 'Zubeen Garg Mon Mur Udi' },
  { key: 'Brahmaputra Baan', fallbackId: 'zXLgYBSdv74', query: 'Bhupen Hazarika Bistirno' },
  { key: 'Morom Bhal Pua', fallbackId: 'zXLgYBSdv74', query: 'Zubeen Garg Maya' },
  { key: 'Jaanmoni Bihu', fallbackId: 'zXLgYBSdv74', query: 'Jaanmoni Bihu Assamese' },
  { key: '52 Gaj Ka Daman', fallbackId: 'Z30jjaCfFR0', query: '52 Gaj Ka Daman Renuka Panwar' },
  { key: 'Solid Body', fallbackId: 'UZjPQ-r5LyA', query: 'Solid Body Ajay Hooda' },
  { key: 'Middle Class', fallbackId: 'kxdX_9NmfDI', query: 'Middle Class Gulzaar Chhaniwala' },
  { key: 'Filter Shot', fallbackId: 'Sh6Z9APq4w4', query: 'Filter Shot Gulzaar Chhaniwala' }
];

async function verify(id) {
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
    const b = await res.arrayBuffer();
    return res.status === 200 && b.byteLength > 1500;
  } catch(e) {
    return false;
  }
}

async function main() {
  const replacements = {};

  for (const item of targets) {
    let chosenId = null;
    try {
      const res = await fetch(`http://localhost:5000/api/search?q=${encodeURIComponent(item.query)}&limit=3`);
      if (res.ok) {
        const data = await res.json();
        const list = data.items || [];
        for (const t of list) {
          const vid = t.videoId || t.id;
          if (vid && typeof vid === 'string' && vid.length === 11 && (await verify(vid))) {
            chosenId = vid;
            break;
          }
        }
      }
    } catch (e) {
      // ignore
    }

    if (!chosenId && (await verify(item.fallbackId))) {
      chosenId = item.fallbackId;
    }

    replacements[item.key] = chosenId;
    console.log(`[Resolved] ${item.key} -> ${chosenId}`);
  }

  // Now replace in scripts/buildStateSeedPools.mjs
  let content = fs.readFileSync('./scripts/buildStateSeedPools.mjs', 'utf8');
  for (const [title, realId] of Object.entries(replacements)) {
    if (realId) {
      // Find track with title and placeholder pattern
      const regex = new RegExp(`(\\{\\s*id:\\s*')[a-z0-9_-]{11}('\\s*,\\s*title:\\s*'${title.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}')`, 'g');
      content = content.replace(regex, `$1${realId}$2`);
    }
  }

  fs.writeFileSync('./scripts/buildStateSeedPools.mjs', content, 'utf8');
  console.log('Updated buildStateSeedPools.mjs! Now building regionalSeedPools.js...');

  const { execSync } = await import('child_process');
  execSync('node scripts/buildStateSeedPools.mjs', { stdio: 'inherit' });
  console.log('REGENERATION COMPLETE!');
}

main().catch(console.error);
