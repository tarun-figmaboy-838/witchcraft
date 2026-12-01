import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/cinzel-decorative/900.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/cormorant-garamond/700-italic.css';
import '@fontsource/medievalsharp/400.css';
import '@fontsource/im-fell-english/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import '@fontsource/lilita-one/400.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/cafe.css';
import './styles/screens.css';
import { App } from './app/App';
import { cssAssetUrl } from './content/assets';

// Painted button art (Figma AI) as CSS variables, resolved against the deploy base URL.
for (const name of ['gold', 'teal', 'rose', 'parchment', 'plum', 'round-plum', 'round-teal']) {
  document.documentElement.style.setProperty(`--img-btn-${name}`, cssAssetUrl(`assets/art/ui/buttons/${name}.webp`));
}
document.documentElement.style.setProperty('--img-btn-play', cssAssetUrl('assets/art/ui/play-button.webp'));
document.documentElement.style.setProperty('--img-card-front', cssAssetUrl('assets/art/ui/card-front.webp'));
// Painted UI kit (Figma AI): bubble, equation board, tags, coin plaque, potion texture.
for (const [name, file] of [
  ['bubble', 'ui/speech-bubble'],
  ['board', 'ui/board'],
  ['tag', 'ui/tag'],
  ['plaque', 'ui/plaque'],
  ['title-sign', 'ui/title-sign'],
  ['potion-texture', 'fx/potion-texture'],
  ['wall', 'scene/interior-wall'],
  ['glitter', 'fx/glitter'],
] as const) {
  document.documentElement.style.setProperty(`--img-${name}`, cssAssetUrl(`assets/art/${file}.webp`));
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
