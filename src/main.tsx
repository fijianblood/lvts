// First, so the browser's install offer is caught even if it comes before the app has drawn anything.
import './lib/installApp'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { moveToNewAddress } from './lib/newAddress'
import LomaChatProvider from './components/LomaChatProvider.tsx'
void moveToNewAddress()
createRoot(document.getElementById('root')!).render(<StrictMode><LomaChatProvider><App /></LomaChatProvider></StrictMode>)
