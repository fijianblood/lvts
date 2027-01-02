import type { ComponentType } from 'react';
import {
  IconTool, IconGift,
  IconHammer, IconHeartbeat, IconMessageCircle,
  IconHomeSearch, IconAbc, IconCpu, IconNews, IconBrain, IconHandStop, IconChess,
} from '@tabler/icons-react';

export interface SitePage {
  id: string;
  label: string;
  icon?: ComponentType<{ size?: number; color?: string; stroke?: number }>;
  color: string;
  blurb: string;
}

export const SITE_PAGES: SitePage[] = [
  { id: 'home', label: 'Home', color: '#2563eb',
    blurb: 'The main landing page — an overview of LomaVata Tech Services, services, free games and learning tools.' },
  { id: 'house', label: 'Noqublox', icon: IconHomeSearch, color: '#f59e0b',
    blurb: 'Noqublox ("noqu" is iTaukei for "my"): a virtual universe of places in Fiji, made by LvTS and played in your web browser. Right now it is Raiwai, by USP and around the blocks — a 3D walk-through of a Suva family home and its yard: play as a member of the family, find 12 hidden tech parts, hunt the Golden Chip and get out through the front gate. During prize rounds the win screen shows a secret code to claim a cash prize paid by M-PAiSA. Visitors can create their own character and explore the neighbourhood together with everyone else online (one shared world with filtered chat): McFarlane Road and its shops, Garden City, Damodar City, the temple, the masjid and the USP campus.' },
  { id: 'kids', label: 'Kids', icon: IconAbc, color: '#6d4aff',
    blurb: 'Two free games for young children in Fiji, in English and iTaukei: Noqu Vuli (ABC, counting 1 to 10, animals and their sounds, shapes and colours, with a daily challenge, stars and a sticker book) and Little Chef Fiji (pretend cooking for ages 3 to 5). Words are read out loud. No sign-up or ads; progress stays on the device.' },
  { id: 'ask', label: 'Loma', icon: IconMessageCircle, color: '#6366f1',
    blurb: 'Loma, the free LvTS AI assistant: ask about repairs, Windows 11 problems, prices and services, or attach a photo, screenshot, PDF, Word, Excel or text file and ask about it.' },
  { id: 'neuron-lab', label: 'Neuron Lab', icon: IconBrain, color: '#0d9488',
    blurb: 'Neuron Lab: watch one artificial neuron learn, right in your browser. Toggle its inputs, move its weights and bias, then press teach and see it learn AND, OR or NOT by itself. It fails at XOR, so switch to 2, 3 or 4 layers and watch a small network learn it. Plain-language notes explain how AI learns, from 1943 to chatbots. No sign-in; nothing is sent anywhere.' },
  { id: 'chess', label: 'Chess', icon: IconChess, color: '#1e4fd8',
    blurb: 'LvTS Chess, made by LomaVata Tech Services: free online chess. Post a challenge in the lobby for anyone on the page to accept, or send a friend a link by WhatsApp. Every move is checked by the LvTS chess server, and a reloaded page goes straight back to the game. No sign-up: names are picked from fixed words and there is no chat, so it is safe for kids. Also two players on one screen.' },
  { id: 'hand-tracker', label: 'Hand Tracker', icon: IconHandStop, color: '#ea580c',
    blurb: 'Hand Tracker, made by LomaVata Tech Services: a free webcam game. A small AI model (handtrack.js) finds your hands right in the browser, reads your hand sign (open hand, fist, pinch or pointing) and you keep a ball in the air by bouncing it off them; it also draws your reach, the furthest your hand has been. Sign letters mode reads 12 letters of the ASL-style one-hand alphabet (A, B, D, F, I, L, O, S, U, V, W, Y) with the MediaPipe hand model from Google so you can type words with your hand; it is not Fiji Sign Language yet. The video is not recorded or uploaded, and the best score stays on the device.' },
  { id: 'services', label: 'Services', icon: IconTool, color: '#2563eb',
    blurb: 'PS5 service in Raiwai, Suva: full teardown, deep dust clean and fresh liquid metal for overheating, loud or shutting-down consoles. Also PC and laptop repair, website design, networking, antivirus, printers, email hosting, gas ovens and Vitikart store setup.' },
  { id: 'blog', label: 'Blog', icon: IconNews, color: '#0ea5e9',
    blurb: 'The LvTS Blog: practical articles on PC security, Windows fixes, websites, networking and technology news for Fiji and the Pacific.' },
  { id: 'labview', label: 'LabVIEW Help', icon: IconCpu, color: '#f5a524',
    blurb: 'LabVIEW project help for university students: one-to-one tutoring in Raiwai, Suva or online. Debugging VIs, Arduino control over NI-VISA, state machines, data logging and web control. Students build their own project; LvTS coaches them.' },
  { id: 'rewards', label: 'Rewards', icon: IconGift, color: '#f59e0b',
    blurb: 'LomaVata Rewards — a Fiji prize-draw loyalty program. Buy an entry or monthly membership via M-PAiSA/My Cash for weekly draws and a monthly Mega Draw.' },
  { id: 'tools', label: 'Free Tools', icon: IconHammer, color: '#f97316',
    blurb: 'Free tools: an image-to-PDF converter (JPEG, HEIC, DNG), a PDF merger and a photo-to-pencil-sketch maker that never upload your files, plus a YouTube downloader that runs on Google Colab.' },
  { id: 'meditrack', label: 'MediTrack', icon: IconHeartbeat, color: '#c1443b',
    blurb: 'A private, device-only health dashboard for blood pressure trends, test results, appointments, and medical history — nothing uploads.' },
];
