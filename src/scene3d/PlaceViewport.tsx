import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Place } from '../engine/types';
import { TURN_STEP_DEG, degreesOf, exists, move, positionOf, resize, rotate, snap } from '../ui/place/edit';
import type { Selection } from '../ui/place/edit';
import { buildRoom, disposeTree, levelGround } from './place-models';
import type { RobotShape } from './place-models';

export type PlaceView = 'persp' | 'top' | 'front' | 'side';
export interface ViewRequest { view: PlaceView; zoom: number; nonce: number }

interface Props {
  place: Place;
  robot: RobotShape;
  selection: Selection;
  tool: 'move' | 'resize' | 'rotate';
  showGrid: boolean;
  step: number;
  request: ViewRequest;
  onSelect: (sel: Selection) => void;
  onCommit: (place: Place) => void;
}

const DIRECTIONS: Record<PlaceView, [number, number, number]> = {
  persp: [0, 0.8, 0.6], top: [0, 1, 0.001], front: [0.96, 0.28, 0], side: [0, 0.28, 0.96],
};

export function PlaceViewport(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const latest = useRef(props);
  latest.current = props;
  const three = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    draw: (place: Place) => void;
    frame: () => void;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc9d6ea);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7b8798, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.01;
    scene.add(sun, sun.target);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 300);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.maxPolarAngle = Math.PI / 2 - 0.08;

    let room: THREE.Group | null = null;
    let ground: THREE.GridHelper | null = null;
    const outline = new THREE.Box3Helper(new THREE.Box3(), 0x14f0cf);
    scene.add(outline);

    const render = () => renderer.render(scene, camera);
    const draw = (place: Place) => {
      const { robot, selection, showGrid, step } = latest.current;
      if (room) {
        scene.remove(room);
        disposeTree(room);
      }
      room = buildRoom(place, robot, showGrid, step);
      scene.add(room);
      if (ground) {
        scene.remove(ground);
        disposeTree(ground);
      }
      ground = levelGround(place, false);
      if (ground) scene.add(ground);
      room.updateMatrixWorld(true);
      outline.visible = exists(place, selection);
      if (outline.visible) {
        const key = JSON.stringify(selection);
        const picked = room.children.find((c) => JSON.stringify(c.userData.sel) === key);
        if (picked) outline.box.setFromObject(picked);
      }
      const reach = Math.max(place.w, place.h);
      sun.position.set(place.w / 2 - reach * 0.4, reach, -place.h / 2 + reach * 0.5);
      sun.target.position.set(place.w / 2, 0, -place.h / 2);
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 3 });
      sun.shadow.camera.updateProjectionMatrix();
      render();
    };

    /** Points the camera at the room, far enough back for the whole room to fit. */
    const frame = () => {
      const { place, request } = latest.current;
      const bounds = room ? new THREE.Box3().setFromObject(room) : new THREE.Box3(
        new THREE.Vector3(0, 0, -place.h),
        new THREE.Vector3(place.w, 0.3, 0),
      );
      const centre = bounds.getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(...DIRECTIONS[request.view]).normalize();
      const right = Math.abs(dir.y) > 0.99
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
      const up = new THREE.Vector3().crossVectors(dir, right).normalize();

      let maxW = 0.5;
      let maxH = 0.5;
      let maxDepth = 0;
      const corner = new THREE.Vector3();
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            corner.set(x, y, z).sub(centre);
            maxW = Math.max(maxW, Math.abs(corner.dot(right)));
            maxH = Math.max(maxH, Math.abs(corner.dot(up)));
            maxDepth = Math.max(maxDepth, corner.dot(dir));
          }
        }
      }

      const halfV = Math.tan((camera.fov * Math.PI) / 360);
      const halfH = halfV * (camera.aspect || 1);
      const distance = Math.max(maxW / halfH, maxH / halfV) * 1.15 + maxDepth;
      camera.position.copy(centre).addScaledVector(dir, distance / request.zoom);
      controls.target.copy(centre);
      controls.update();
      render();
    };

    const resizeView = () => {
      const width = host.clientWidth || 640;
      const height = host.clientHeight || 420;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frame();
    };

    const ray = new THREE.Raycaster();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const aim = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2), camera);
    };
    const floorPoint = () => {
      if (!room) return null;
      // Worked out on the floor itself, which may be leaning.
      const p = ray.ray.clone().applyMatrix4(room.matrixWorld.clone().invert()).intersectPlane(floorPlane, new THREE.Vector3());
      return p ? { x: p.x, y: -p.z } : null;
    };

    let drag: { sel: Selection; dx: number; dy: number; at: { x: number; y: number }; from: [number, number]; draft: Place | null } | null = null;

    // Listening on the host, before OrbitControls sees the event, so a drag on a thing does not also turn the view.
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !room) return;
      aim(e);
      const hit = ray.intersectObjects(room.children, true).find((h) => h.object.userData.sel);
      const sel: Selection = hit ? hit.object.userData.sel : null;
      latest.current.onSelect(sel);
      const at = floorPoint();
      const position = positionOf(latest.current.place, sel);
      if (!sel || !at || !position) return;
      controls.enabled = false;
      host.setPointerCapture?.(e.pointerId);
      drag = { sel, dx: position.x - at.x, dy: position.y - at.y, at, from: [e.clientX, e.clientY], draft: null };
    };
    const moving = (e: PointerEvent) => {
      if (!drag || Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) return;
      aim(e);
      const at = floorPoint();
      if (!at) return;
      const { place, tool, step } = latest.current;
      const box = drag.sel?.type === 'box' ? place.boxes[drag.sel.index] : drag.sel?.type === 'tape' ? place.tape?.[drag.sel.index] : undefined;
      const area = box ?? (drag.sel?.type === 'patch' ? place.surfaces[drag.sel.index] : undefined);
      if (tool === 'rotate') {
        if (!box) return;
        // Turn by the angle swept around the middle of the box.
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const swept = Math.atan2(at.y - cy, at.x - cx) - Math.atan2(drag.at.y - cy, drag.at.x - cx);
        drag.draft = rotate(place, drag.sel, snap(degreesOf(box) + (swept * 180) / Math.PI, step ? TURN_STEP_DEG : 0));
      } else if (tool === 'resize' && area) {
        const cx = area.x + area.w / 2;
        const cy = area.y + area.h / 2;
        const angle = box?.angle ?? 0;
        drag.draft = angle
          ? resize(place, drag.sel, 2 * Math.abs((at.x - cx) * Math.cos(angle) + (at.y - cy) * Math.sin(angle)),
            2 * Math.abs((at.y - cy) * Math.cos(angle) - (at.x - cx) * Math.sin(angle)), step)
          : resize(place, drag.sel, at.x - area.x, at.y - area.y, step);
      } else {
        drag.draft = move(place, drag.sel, at.x + drag.dx, at.y + drag.dy, step);
      }
      draw(drag.draft);
    };
    // The change is saved once, on release, so one Undo takes the whole drag back.
    const up = () => {
      if (!drag) return;
      const { draft } = drag;
      drag = null;
      controls.enabled = true;
      if (draft) latest.current.onCommit(draft);
    };
    const cancel = () => {
      if (!drag) return;
      drag = null;
      controls.enabled = true;
      draw(latest.current.place);
    };

    host.addEventListener('pointerdown', down, true);
    host.addEventListener('pointermove', moving);
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', cancel);
    controls.addEventListener('change', render);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resizeView);
    observer?.observe(host);
    three.current = { camera, controls, draw, frame };
    draw(latest.current.place);
    resizeView();

    return () => {
      observer?.disconnect();
      host.removeEventListener('pointerdown', down, true);
      host.removeEventListener('pointermove', moving);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', cancel);
      controls.dispose();
      if (room) disposeTree(room);
      if (ground) disposeTree(ground);
      renderer.dispose();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      three.current = null;
    };
  }, []);

  const { place, robot, selection, showGrid, step, request } = props;
  const selectionKey = JSON.stringify(selection);
  useEffect(() => { three.current?.draw(place); }, [place, robot.length, robot.width, robot.sensor, selectionKey, showGrid, step]);
  useEffect(() => { three.current?.frame(); }, [request, place.w, place.h]);

  if (webglError) return <div className="viewport-fallback" role="img" aria-label="3D room editor">3D view unavailable here. Use the panels to edit the room.</div>;
  return <div ref={hostRef} className="place-canvas" />;
}
