import * as THREE from 'three';
import { camAz, camera, phone, renderer, scene, updateCamera } from './scene.js';
import { animateHouse, feather, lights, wand, wandStick } from './house.js';
import { animateYard } from './yard.js';
import { advanceClock, hour, simT } from './clock.js';
import { cats, people, updateCat, updateMeals, updateMovieNight, updatePerson, updatePlay } from './sim.js';
import { updateBubble } from './bubbles.js';
import { lampLevel, updateDay } from './daycycle.js';
import { fireLit, updateWeather } from './season.js';
import { updateStatus } from './ui.js';
import { Q } from './clock.js';
import { freezeStatic } from './freeze.js';
import './plants.js';
import './characters.js';
import './audio.js';

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
const doing = (spot, test = () => true) => people.some(p => p.mode === 'act' && p.spot === spot && test(p));

function frame() {
  const dt = Math.min(.05, clock.getDelta()), T = clock.elapsedTime, sdt = advanceClock(dt);

  // world: time of day, weather, camera
  updateWeather(simT); updateCamera(dt); updateDay();
  animateHouse({ T, simT, camAz, lit: fireLit(hour), lamp: lampLevel, using: spot => doing(spot),
                 brewing: doing('coffee', p => p.timer > p.dur * .55), baking: doing('bake'), cooking: doing('cook') });
  animateYard(dt, T, { camAz, lamp: lampLevel });

  // life: household routines, Izzy and Nik, the cats
  updateMeals(); updateMovieNight();
  wand.active = false; wandStick.visible = feather.visible = false;
  people.forEach(p => updatePerson(p, sdt));
  updatePlay(sdt);
  cats.forEach(c => updateCat(c, sdt));
  people.forEach(p => updateBubble(p, false, sdt)); cats.forEach(c => updateBubble(c, true, sdt));

  updateStatus();
  renderer.render(scene, camera);
  adapt();
  requestAnimationFrame(frame);
}

// Adaptive quality: TVs and weak laptops pass the phone check but can't keep up at full resolution with every lamp,
// so watch the real frame rate and step down (never back up, to avoid flicker) while it stays under ~30 fps.
const STEPS = [() => lights.slice(3).forEach(l => l.visible = false),                  // extra lamp lights cost every pixel
               () => renderer.setPixelRatio(Math.min(devicePixelRatio, 1)),
               () => renderer.setPixelRatio(.75)];
let step = 0, last = performance.now(), acc = 0, n = 0, warm = 0;
function adapt() {
  const now = performance.now(), ms = now - last; last = now;
  if (ms > 250 || ++warm < 120 || step >= STEPS.length) return;   // skip hidden-tab gaps and the first ~2 s of shader compiling
  acc += ms; if (++n < 90) return;
  if (acc / n > 34) { STEPS[step++](); warm = 0; if (Q.has('debug')) console.log('quality step', step, (acc / n).toFixed(1) + ' ms'); }
  acc = n = 0;
}
const frozen = freezeStatic(scene);   // merge everything that never moves
if (phone) STEPS[step++]();   // phones start without the extra lamp lights
if (Q.has('lite')) while (step < STEPS.length) STEPS[step++]();   // ?lite: lowest quality straight away
if (Q.has('debug')) { window.cozy = { renderer, scene }; console.log('static meshes merged:', frozen); }   // ?debug: inspect from the console, e.g. cozy.renderer.info
frame();
