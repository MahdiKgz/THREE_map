import maplibregl from "maplibre-gl";
import * as THREE from "three";
import * as turf from "@turf/turf";
import { GLTFLoader } from "three/examples/jsm/Addons.js";

const map = new maplibregl.Map({
  container: "map",
  style:
    "https://api.maptiler.com/maps/streets/style.json?key=ptfxXLdhtmf4nGINCED1",
  zoom: 15,
  center: [51.389, 35.689],
  pitch: 60,
  canvasContextAttributes: { antialias: true },
});

const route = turf.lineString([
  [51.389, 35.689], //start
  [51.391, 35.693],
  [51.392, 35.697],
  [51.394, 35.702],
  [51.396, 35.706],
  [51.398, 35.709],
  [51.4, 35.712],
  [51.402, 35.716], // end
]);
const lineDistance = turf.length(route, { units: "kilometers" });

let progress = 0;
let modelScene = null;
let speed = 0.005;

const speedRange = document.querySelector(".speed-range");
const speedValue = document.querySelector(".speed-value");

speedRange.addEventListener("change", (e) => {
  const value = Number(e.target.value);
  speed = value * 0.001;
  speedValue.innerHTML = `speed : ${Math.floor(speed * 1000)}`;
});

const customLayer = {
  id: "3d-model",
  type: "custom",
  renderingMode: "3d",
  onAdd(map, gl) {
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();

    // 💡 نور
    const ambientLight = new THREE.AmbientLight(0x404040, 2);
    this.scene.add(ambientLight);
    const sunLight = new THREE.DirectionalLight(0xffffff, 2);
    sunLight.position.set(100, 200, 300);
    this.scene.add(sunLight);

    //  load the model
    const loader = new GLTFLoader();
    loader.load("http://localhost:5173/airplane_model.glb", (gltf) => {
      modelScene = gltf.scene;
      modelScene.scale.set(1, 1, 1);
      this.scene.add(modelScene);
    });

    this.map = map;
    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
    });
    this.renderer.autoClear = false;
  },
  render(gl, args) {
    if (!modelScene) return;

    // move on route
    progress += speed;
    if (progress > 1) progress = 0;

    const along = turf.along(route, lineDistance * progress, {
      units: "kilometers",
    });
    const coords = along.geometry.coordinates;

    // update the radius below model
    const circle = turf.circle(coords, 0.05, {
      steps: 64,
      units: "kilometers",
    }); // 50m radius
    map.getSource("plane-circle").setData(circle);

    // bearing to north
    const nextPoint = turf.along(route, lineDistance * (progress + 0.001), {
      units: "kilometers",
    });
    const bearing = turf.bearing(turf.point(coords), nextPoint);
    modelScene.rotation.set(
      0,
      THREE.MathUtils.degToRad(-(bearing * Math.PI)),
      0
    );

    //  altitude of Model on (150 meters from ground)
    const modelMatrix = map.transform.getMatrixForModel(coords, 150);
    const m = new THREE.Matrix4().fromArray(
      args.defaultProjectionData.mainMatrix
    );
    const l = new THREE.Matrix4().fromArray(modelMatrix);

    this.camera.projectionMatrix = m.multiply(l);
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    this.map.triggerRepaint();
  },
};

map.on("style.load", () => {
  map.setProjection({ type: "globe" });
  map.addSource("route", { type: "geojson", data: route });
  map.addLayer({
    id: "route-line",
    type: "line",
    source: "route",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": "#ff0000", "line-width": 4 },
  });

  // circle
  map.addSource("plane-circle", {
    type: "geojson",
    data: turf.circle([51.389, 35.689], 0.05, {
      steps: 64,
      units: "kilometers",
    }),
  });
  map.addLayer({
    id: "plane-circle-layer",
    type: "fill",
    source: "plane-circle",
    paint: {
      "fill-color": "rgba(0, 100, 255, 0.2)",
      "fill-outline-color": "rgba(0, 100, 255, 0.6)",
    },
  });

  map.addLayer(customLayer);
});
