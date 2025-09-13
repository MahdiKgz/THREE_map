import maplibregl from "maplibre-gl";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/Addons.js";
import * as satellite from "satellite.js";

// 🛰️ TLE (ایستگاه فضایی بین‌المللی - ISS)
const tleLine1 =
  "1 25544U 98067A   24256.55668981  .00016717  00000-0  10270-3 0  9001";
const tleLine2 =
  "2 25544  51.6432 200.2743 0008885  73.5675  44.8131 15.50013461  9995";
const satrec = satellite.twoline2satrec(tleLine1, tleLine2);

// 🗺️ Map setup
const map = new maplibregl.Map({
  container: "map",
  style:
    "https://api.maptiler.com/maps/streets/style.json?key=ptfxXLdhtmf4nGINCED1",
  zoom: 2,
  center: [0, 0],
  pitch: 0,
  canvasContextAttributes: { antialias: true },
  projection: "globe",
});

let modelScene = null;

function getSatellitePosition() {
  const now = new Date();
  const posVel = satellite.propagate(satrec, now);
  const gmst = satellite.gstime(now);
  const positionGd = satellite.eciToGeodetic(posVel.position, gmst);

  const longitude = satellite.degreesLong(positionGd.longitude);
  const latitude = satellite.degreesLat(positionGd.latitude);
  const altitude = positionGd.height * 1000; // متر

  return { longitude, latitude, altitude };
}

const customLayer = {
  id: "satellite-model",
  type: "custom",
  renderingMode: "3d",
  onAdd(map, gl) {
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();

    // 💡 نورپردازی
    const ambient = new THREE.AmbientLight(0xffffff, 2);
    this.scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xffffff, 2);
    sunLight.position.set(100, 200, 300);
    this.scene.add(sunLight);

    // 📦 بارگذاری مدل ماهواره
    const loader = new GLTFLoader();
    loader.load("http://localhost:5173/satellite.glb", (gltf) => {
      modelScene = gltf.scene;
      modelScene.scale.set(1000, 1000, 1000); // چون ارتفاع ~400km → مقیاس بزرگ لازم داریم
      this.scene.add(modelScene);
    });

    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
    });
    this.renderer.autoClear = false;
  },
  render(gl, args) {
    if (!modelScene) return;

    // 📡 گرفتن مختصات لحظه‌ای
    const { longitude, latitude, altitude } = getSatellitePosition();

    // 📐 ماتریس مدل
    const modelMatrix = map.transform.getMatrixForModel(
      [longitude, latitude],
      altitude
    );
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
  map.addLayer(customLayer);
});
