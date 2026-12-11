// Entry point for the public site.
import { setupPanels, loadData } from './panels.js';
import { startWorld } from './world/index.js';

setupPanels();
startWorld();   // the 3D planet (or the plain menu when WebGL isn't available)
loadData();
