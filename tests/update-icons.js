import fs from 'fs';
import path from 'path';

const logoPath = 'c:/Users/HP/Desktop/my-projects/Stock-maanagment/public/logo.jpg';
const resPath = 'c:/Users/HP/Desktop/my-projects/Stock-maanagment/android/app/src/main/res';

const mipmapFolders = [
  'mipmap-mdpi',
  'mipmap-hdpi',
  'mipmap-xhdpi',
  'mipmap-xxhdpi',
  'mipmap-xxxhdpi'
];

for (const folder of mipmapFolders) {
  const targetDir = path.join(resPath, folder);
  if (fs.existsSync(targetDir)) {
    fs.copyFileSync(logoPath, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(logoPath, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(logoPath, path.join(targetDir, 'ic_launcher_foreground.png'));
    console.log(`Successfully updated icons in ${folder}`);
  }
}
