// Parts and surfaces. Units: metres, kilograms, radians per second, newton metres.
//
// Every entry has a `source`. DESIGN means we chose the value for a generic teaching
// robot. It is not a measurement and does not describe a real product.

import type { Catalogue } from '../engine/types';
import { workshop } from './workshop';

const DESIGN = 'design value, not measured';

export const catalogue: Catalogue = {
  version: 2,

  // trackWidth: distance between left and right wheels. wheelBase: front to back support.
  // clearance: gap under the chassis. balanceHeight: height of the chassis's own balance point.
  chassis: {
    small: { length: 0.4, width: 0.36, deckHeight: 0.15, clearance: 0.03, trackWidth: 0.3, wheelBase: 0.3, mass: 5, balanceHeight: 0.08, source: DESIGN },
    large: { length: 0.6, width: 0.5, deckHeight: 0.18, clearance: 0.03, trackWidth: 0.42, wheelBase: 0.5, mass: 8, balanceHeight: 0.09, source: DESIGN },
  },
  wheels: {
    standard: { radius: 0.05, mass: 0.5, source: DESIGN },
  },
  // Torques are the total for both driven wheels.
  motor: {
    standard: { turnRate: 30, driveTorque: 1.5, brakeTorque: 3, mass: 1, source: DESIGN },
  },
  battery: {
    standard: { mass: 1, source: DESIGN },
  },
  sensors: {
    distance: { range: 4, directions: ['front', 'left', 'right'], source: DESIGN },
  },

  // grip: friction between the wheels and the surface.
  surfaces: {
    dry: { grip: 0.7, source: DESIGN },
    wet: { grip: 0.3, source: DESIGN },
    soapy: { grip: 0.1, source: 'same value as ice' },
    ice: { grip: 0.1, source: 'ice value quoted in docs/03-app-plan.md, section 1' },
  },

  // Parts for robots that the user wires (scene version 2).
  workshop,
};
