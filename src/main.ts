import './styles.css';
import { App } from './app';
import { desktop } from './desktop';
import { startLoop } from './game/loop';
import { startDevicePicker } from './ui/devicePicker';
import { INTRODUCED } from './ui/screens/start';

// The app is a single canvas plus a few overlay screens; see app.ts for the flow.
const app = new App(document.querySelector<HTMLCanvasElement>('#game')!, document.querySelector<HTMLElement>('#ui')!);
if (new URLSearchParams(location.search).has('debug')) app.settings.debug = true;
app.go('title');
// http://localhost:5173/?mock starts with the simulated trainer already connected.
if (new URLSearchParams(location.search).has('mock')) void app.useMockTrainer().then(() => app.go('title'));
// A first visit in a browser is told which browsers can reach a trainer.
else if (!desktop() && !localStorage.getItem(INTRODUCED)) app.go('start');
// The desktop app has no .env: it picks Bluetooth devices itself and asks for the Strava keys once.
const bridge = desktop();
if (bridge) {
  startDevicePicker(bridge);
  void bridge.strava().then((keys) => {
    if (keys && !keys.configured && !localStorage.getItem('spandex-climb.welcomed')) {
      localStorage.setItem('spandex-climb.welcomed', '1');
      app.go('welcome');
    }
  });
}
startLoop(
  (dt) => app.update(dt),
  (fps) => app.render(fps),
);
