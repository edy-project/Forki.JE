import { createRoot } from 'react-dom/client';
import { initFirebase } from './lib/firebase';
import './index.css';

async function bootstrap() {
  await initFirebase();
  const { default: App } = await import('./App.tsx');
  createRoot(document.getElementById('root')!).render(<App />);
}

void bootstrap();
