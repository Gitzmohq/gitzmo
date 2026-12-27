import {
  buildCityLayout,
  type CityFileMetric,
  type ColorBy,
  colorForCityValue,
  type FootprintBy,
  type HeightBy,
} from "@gitzmo/city";
import { useEffect, useMemo, useRef } from "react";

export type CityCameraPreset = "reset" | "top" | "iso";

export type CitySceneProps = {
  files: CityFileMetric[];
  previousFiles?: CityFileMetric[];
  heightBy: HeightBy;
  footprintBy: FootprintBy;
  colorBy: ColorBy;
  selectedPath: string | null;
  onSelect: (path: string | null) => void;
  onHover: (path: string | null, point?: { x: number; y: number }) => void;
  cameraPreset: CityCameraPreset | null;
  presetToken: number;
};

type CityApi = {
  camera: any;
  controls: any;
  highlight: (path: string | null) => void;
};

function applyCameraPreset(camera: any, controls: any, preset: CityCameraPreset) {
  // Iso / reset pulled back ~25% with a slightly raised look-at so tall
  // buildings and front district pads keep breathing room in the viewport.
  if (preset === "top") {
    camera.position.set(0, 240, 0.01);
    controls.target.set(0, 0, 0);
  } else if (preset === "iso") {
    camera.position.set(140, 165, 140);
    controls.target.set(0, 22, 0);
  } else {
    camera.position.set(110, 118, 148);
    controls.target.set(0, 18, 0);
  }
  controls.update();
}

function districtPadColor(path: string): string {
  let hash = 0;
  for (let i = 0; i < path.length; i += 1) {
    hash = (hash * 31 + path.charCodeAt(i)) | 0;
  }
  const palette = ["#4a6274", "#3d5566", "#556b7a", "#455d6e", "#5a7384"];
  return palette[Math.abs(hash) % palette.length] ?? "#4a6274";
}

export function CityScene(props: CitySceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const tooltipHostRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(props.onSelect);
  const onHoverRef = useRef(props.onHover);
  onSelectRef.current = props.onSelect;
  onHoverRef.current = props.onHover;

  const previousLoc = useMemo(() => {
    const map = new Map<string, number>();
    for (const file of props.previousFiles ?? []) {
      map.set(file.path, typeof file.loc === "number" ? file.loc : 0);
    }
    return map;
  }, [props.previousFiles]);

  const layout = useMemo(
    () =>
      buildCityLayout({
        files: props.files,
        heightBy: props.heightBy,
        footprintBy: props.footprintBy,
        colorBy: props.colorBy,
        previousLocByPath: previousLoc,
      }),
    [props.files, props.heightBy, props.footprintBy, props.colorBy, previousLoc],
  );

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || typeof window === "undefined") return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    void (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (cancelled || !mountRef.current) return;
      const host = mountRef.current;

      const width = host.clientWidth || 960;
      const height = host.clientHeight || 540;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color("#e8eef2");
      scene.fog = new THREE.Fog("#e8eef2", 160, 320);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
      camera.position.set(140, 165, 140);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      host.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.maxPolarAngle = Math.PI * 0.48;
      controls.minDistance = 40;
      controls.maxDistance = 360;
      controls.target.set(0, 22, 0);
      controls.update();

      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 1.05);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xffffff, 1.15);
      sun.position.set(40, 80, 20);
      sun.castShadow = true;
      scene.add(sun);

      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(layout.width + 24, layout.depth + 24),
        new THREE.MeshStandardMaterial({
          color: "#eef3f7",
          roughness: 0.98,
          metalness: 0.01,
        }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      const grid = new THREE.GridHelper(layout.width + 14, 24, 0xd0dae3, 0xe8eef3);
      grid.position.y = 0.02;
      scene.add(grid);

      const maxColor = Math.max(...layout.buildings.map((b) => b.colorValue), 1);
      const buildingMeshes: InstanceType<typeof THREE.Mesh>[] = [];
      const byPath = new Map<string, InstanceType<typeof THREE.Mesh>>();

      const padHeight = 2.6;
      for (const district of layout.districts) {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(district.width * 0.96, padHeight, district.depth * 0.96),
          new THREE.MeshStandardMaterial({
            color: districtPadColor(district.path),
            roughness: 0.88,
            metalness: 0.05,
          }),
        );
        pad.position.set(district.x, padHeight / 2, district.y);
        pad.receiveShadow = true;
        pad.castShadow = true;
        scene.add(pad);

        const rim = new THREE.Mesh(
          new THREE.BoxGeometry(district.width * 1.01, 0.28, district.depth * 1.01),
          new THREE.MeshStandardMaterial({
            color: "#2f4350",
            roughness: 0.78,
            metalness: 0.1,
          }),
        );
        rim.position.set(district.x, padHeight + 0.12, district.y);
        rim.receiveShadow = true;
        scene.add(rim);
      }

      const districtLift = padHeight + 0.35;
      for (const building of layout.buildings) {
        const geometry = new THREE.BoxGeometry(
          building.width * 0.78,
          building.height,
          building.depth * 0.78,
        );
        const material = new THREE.MeshStandardMaterial({
          color: colorForCityValue(building.colorValue, maxColor),
          roughness: 0.55,
          metalness: 0.08,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(building.x, districtLift + building.height / 2, building.y);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.path = building.path;
        mesh.userData.deltaLoc = building.deltaLoc;
        scene.add(mesh);
        buildingMeshes.push(mesh);
        byPath.set(building.path, mesh);

        if (building.deltaLoc != null && building.deltaLoc !== 0) {
          const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 10, 10),
            new THREE.MeshStandardMaterial({
              color: building.deltaLoc > 0 ? "#15803d" : "#b91c1c",
              emissive: building.deltaLoc > 0 ? "#166534" : "#7f1d1d",
              emissiveIntensity: 0.35,
            }),
          );
          marker.position.set(building.x, districtLift + building.height + 1.2, building.y);
          scene.add(marker);
        }
      }

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();

      const onPointerMove = (event: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(buildingMeshes, false);
        const hit = hits[0];
        if (hit?.object && "userData" in hit.object) {
          const path = String((hit.object as InstanceType<typeof THREE.Mesh>).userData.path ?? "");
          onHoverRef.current(path || null, {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          });
          renderer.domElement.style.cursor = path ? "pointer" : "default";
        } else {
          onHoverRef.current(null);
          renderer.domElement.style.cursor = "default";
        }
      };

      const onClick = () => {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(buildingMeshes, false);
        const hit = hits[0];
        if (hit?.object) {
          onSelectRef.current(
            String((hit.object as InstanceType<typeof THREE.Mesh>).userData.path ?? "") || null,
          );
        } else {
          onSelectRef.current(null);
        }
      };

      renderer.domElement.addEventListener("pointermove", onPointerMove);
      renderer.domElement.addEventListener("click", onClick);

      let frame = 0;
      const animate = () => {
        frame = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      const onResize = () => {
        const nextWidth = host.clientWidth || width;
        const nextHeight = host.clientHeight || height;
        camera.aspect = nextWidth / nextHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(nextWidth, nextHeight);
      };
      window.addEventListener("resize", onResize);

      const api: CityApi = {
        camera,
        controls,
        highlight(path: string | null) {
          for (const [key, mesh] of byPath) {
            const material = mesh.material as InstanceType<typeof THREE.MeshStandardMaterial>;
            material.emissive = new THREE.Color(key === path ? "#0f766e" : "#000000");
            material.emissiveIntensity = key === path ? 0.45 : 0;
          }
        },
      };
      (host as HTMLDivElement & { __cityApi?: CityApi }).__cityApi = api;

      cleanup = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("resize", onResize);
        renderer.domElement.removeEventListener("pointermove", onPointerMove);
        renderer.domElement.removeEventListener("click", onClick);
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentElement === host) {
          host.removeChild(renderer.domElement);
        }
        scene.clear();
        delete (host as HTMLDivElement & { __cityApi?: CityApi }).__cityApi;
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [layout]);

  useEffect(() => {
    const mount = mountRef.current as (HTMLDivElement & { __cityApi?: CityApi }) | null;
    mount?.__cityApi?.highlight(props.selectedPath);
  }, [props.selectedPath]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: presetToken is an imperative trigger
  useEffect(() => {
    if (!props.cameraPreset) return;
    const mount = mountRef.current as (HTMLDivElement & { __cityApi?: CityApi }) | null;
    if (!mount?.__cityApi) return;
    applyCameraPreset(mount.__cityApi.camera, mount.__cityApi.controls, props.cameraPreset);
  }, [props.cameraPreset, props.presetToken]);

  return (
    <div className="gz-city-stage" ref={tooltipHostRef}>
      <div ref={mountRef} className="gz-city-canvas" data-testid="city-canvas" />
    </div>
  );
}
