import { createRoot } from 'react-dom/client';
import 'nes.css/css/nes-core.min.css';
import './styles/app.css';
import './styles/care.css';
import './styles/social.css';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(<App />);
