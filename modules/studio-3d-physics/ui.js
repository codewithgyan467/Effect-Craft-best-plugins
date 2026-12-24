export async function mount(container, bridge) {
  container.innerHTML = `
    <div class="workflow-scroll">
      <div class="tabs" style="margin-bottom:14px;">
        <button class="tab active s3d-subtab" data-sub="stage">Sub-Tab A: Open-Source 3D Stage (Three.js)</button>
        <button class="tab s3d-subtab" data-sub="physics">Sub-Tab B: 2D Physics Sandbox &amp; Baker (Matter.js)</button>
        <button class="tab s3d-subtab" data-sub="char">Sub-Tab C: 2D Character &amp; Lip-Sync Auto-Rigger</button>
      </div>

      <!-- SUB-TAB A: 3D STAGE -->
      <div id="s3dStagePane" class="s3d-pane">
        <div class="camroto-workspace" style="padding:0;">
          <section class="camroto-col">
            <div class="assist-card">
              <h2>3D Stage Viewport &amp; Ground Shadow Catcher</h2>
              <div id="s3dViewportWrap" class="waveform-wrap" style="height:360px;position:relative;overflow:hidden;padding:0;">
                <canvas id="s3dCanvas" width="760" height="360" style="width:100%;height:100%;display:block;"></canvas>
              </div>
              <div class="assist-btn-row" style="margin-top:10px;">
                <label class="btn secondary" style="cursor:pointer;">Load .GLB / .GLTF<input id="s3dGlbFile" type="file" accept=".glb,.gltf" class="hidden" /></label>
                <button id="s3dCamReadBtn" class="btn secondary" type="button">Read EffectCraft Camera</button>
                <button id="s3dCamPushBtn" class="btn primary-outline" type="button">Push Camera to EffectCraft</button>
                <button id="s3dRenderImportBtn" class="btn primary" type="button">Render RGBA + Z-Depth &amp; Import</button>
              </div>
            </div>
          </section>

          <section class="camroto-col">
            <div class="assist-card">
              <h2>Scene Geometry, Lighting &amp; Passes</h2>
              <div class="caps-settings-grid">
                <label>3D Object / Preset
                  <select id="s3dObjSel">
                    <option value="extrude_text">Extruded 3D Headline Slab</option>
                    <option value="torus_knot">Sculpted Chrome Knot</option>
                    <option value="floating_card">Beveled Glass Monolith</option>
                    <option value="sphere_cluster">Orbital Sphere Trio</option>
                  </select>
                </label>
                <label>3D Headline Text <input id="s3dTextInp" type="text" value="STUDIO 3D" /></label>
                <label>Studio HDRI Tint
                  <select id="s3dLightSel">
                    <option value="studio">Crisp Studio Daylight</option>
                    <option value="cyber">Neon Cyan / Magenta</option>
                    <option value="sunset">Warm Tungsten Rim</option>
                  </select>
                </label>
                <label>Accent Color <input id="s3dColorInp" type="color" value="#38BDF8" /></label>
                <label>Metallic % <input id="s3dMetalNum" type="number" min="0" max="100" value="75" /></label>
                <label>Spin Speed deg/s <input id="s3dSpinNum" type="number" min="-180" max="180" value="45" /></label>
                <label>Export Frames (1=Still) <input id="s3dFramesNum" type="number" min="1" max="60" value="1" /></label>
                <label class="s-toggle-row" style="padding-top:14px;"><input id="s3dShadowChk" type="checkbox" checked /><span>Shadow Catcher</span></label>
                <label class="s-toggle-row" style="padding-top:14px;"><input id="s3dDepthChk" type="checkbox" checked /><span>Export Z-Depth Pass</span></label>
              </div>
              <div id="s3dStatusLbl" class="status-bar" style="margin-top:8px;">3D Stage Ready. Drag viewport to orbit or load any .glb/.gltf model.</div>
            </div>
          </section>
        </div>
      </div>

      <!-- SUB-TAB B: 2D PHYSICS SANDBOX -->
      <div id="s3dPhysicsPane" class="s3d-pane hidden">
        <div class="camroto-workspace" style="padding:0;">
          <section class="camroto-col">
            <div class="assist-card">
              <h2>Matter.js 2D Rigid-Body Simulation Canvas</h2>
              <div class="waveform-wrap" style="padding:0;overflow:hidden;">
                <canvas id="physCanvas" width="760" height="428" style="width:100%;height:auto;display:block;"></canvas>
              </div>
              <div class="assist-btn-row" style="margin-top:9px;">
                <button id="physPullBtn" class="btn secondary" type="button">Pull Selected Layers</button>
                <button id="physPlayBtn" class="btn secondary" type="button">Play / Pause</button>
                <button id="physResetBtn" class="btn secondary" type="button">Reset Scene</button>
                <button id="physChainBtn" class="btn secondary" type="button">Link Chain / Spring</button>
                <button id="physExplodeBtn" class="btn primary-outline" type="button">Explosion Impulse</button>
                <button id="physBakeBtn" class="btn primary" type="button">Bake to Timeline (1 Undo)</button>
              </div>
            </div>
          </section>

          <section class="camroto-col">
            <div class="assist-card">
              <h2>Physics World Tuning</h2>
              <div class="caps-settings-grid">
                <label>Gravity Y <input id="physGravY" type="number" min="-2" max="3" step="0.1" value="1.0" /></label>
                <label>Wind / Gravity X <input id="physGravX" type="number" min="-2" max="2" step="0.1" value="0.0" /></label>
                <label>Bounciness (0-1) <input id="physRest" type="number" min="0" max="1" step="0.05" value="0.68" /></label>
                <label>Friction (0-1) <input id="physFric" type="number" min="0" max="1" step="0.05" value="0.25" /></label>
                <label>Explosion Force <input id="physBlast" type="number" min="1" max="12" step="0.5" value="4.5" /></label>
                <label>Bake Duration (sec) <input id="physDur" type="number" min="0.5" max="8" step="0.5" value="3.0" /></label>
                <label class="s-toggle-row" style="padding-top:14px;"><input id="physWallsChk" type="checkbox" checked /><span>Floor &amp; Side Walls</span></label>
              </div>
              <div id="physStatusLbl" class="status-bar" style="margin-top:10px;">Pull selected EffectCraft layers or test demo blocks, then click Bake to Timeline.</div>
            </div>
          </section>
        </div>
      </div>

      <!-- SUB-TAB C: CHARACTER AUTO-RIGGER -->
      <div id="s3dCharPane" class="s3d-pane hidden">
        <div class="assist-card">
          <div class="studio-modal-head">
            <div>
              <h2>Modular 2D Character &amp; Auto Lip-Sync Rigger</h2>
              <p class="insp-desc">Connects separated character artwork into a 1-undo Character Master hierarchy with secondary hair spring physics, auto eye-blink, phoneme lip-sync, and 360 deg turn slider.</p>
            </div>
            <button id="charInspectBtn" class="btn secondary" type="button">Scan Comp Layers</button>
          </div>
          <div class="caps-settings-grid" style="margin-top:10px;">
            <label>Base Body Layer <select id="chBodySel" class="ch-role-sel"></select></label>
            <label>Head Layer <select id="chHeadSel" class="ch-role-sel"></select></label>
            <label>Hair Layer <select id="chHairSel" class="ch-role-sel"></select></label>
            <label>Eyes Layer <select id="chEyesSel" class="ch-role-sel"></select></label>
            <label>Mouth Layer <select id="chMouthSel" class="ch-role-sel"></select></label>
            <label>Arms / Props Layer <select id="chArmsSel" class="ch-role-sel"></select></label>
          </div>
          <div class="caps-settings-grid" style="margin-top:10px;">
            <label>Hair Spring Damping % <input id="chHairDamp" type="number" min="10" max="95" value="68" /></label>
            <label>Blink Interval (sec) <input id="chBlinkSec" type="number" min="0.8" max="10" step="0.2" value="3.2" /></label>
            <label>Initial Turn Angle (0-360 deg) <input id="chTurnDeg" type="number" min="0" max="360" step="5" value="0" /></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chMatteChk" type="checkbox" checked /><span>Spill Suppress + De-Fringe</span></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chAnchorChk" type="checkbox" checked /><span>Snap Neck/Root Anchors</span></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chSpringChk" type="checkbox" checked /><span>Secondary Hair Spring</span></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chBlinkChk" type="checkbox" checked /><span>Auto Eye-Blink</span></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chTurnChk" type="checkbox" checked /><span>360 Turn Perspective Slider</span></label>
            <label class="s-toggle-row" style="padding-top:14px;"><input id="chLipChk" type="checkbox" checked /><span>Phoneme / Audio Lip-Sync</span></label>
          </div>
          <div class="assist-btn-row" style="margin-top:12px;">
            <button id="chBuildRigBtn" class="btn primary" type="button">Build Character Rig (1 Undo Group)</button>
          </div>
          <div id="charStatusLbl" class="status-bar" style="margin-top:8px;">Scan comp layers to assign sprites, or leave unassigned to generate a ready-to-swap starter rig.</div>
        </div>
      </div>
    </div>
  `;

  // Sub-Tab Switcher
  let activeSub = "stage";
  container.querySelectorAll(".s3d-subtab").forEach((btn) => {
    btn.onclick = () => {
      activeSub = btn.dataset.sub;
      container.querySelectorAll(".s3d-subtab").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("s3dStagePane")?.classList.toggle("hidden", activeSub !== "stage");
      document.getElementById("s3dPhysicsPane")?.classList.toggle("hidden", activeSub !== "physics");
      document.getElementById("s3dCharPane")?.classList.toggle("hidden", activeSub !== "char");
      if (activeSub === "physics") ensureMatterInit();
      if (activeSub === "char") refreshCharacterLayers();
    };
  });

  // === SUB-TAB A: Three.js 3D Stage ===
  let THREE = null;
  let OrbitControls = null;
  let GLTFLoader = null;
  let scene = null;
  let camera = null;
  let renderer = null;
  let controls = null;
  let activeGroup = null;
  let loadedCustomModel = null;
  let animTime = 0;

  function setStageStatus(msg, err = false) {
    const el = document.getElementById("s3dStatusLbl");
    if (el) { el.textContent = msg; el.style.color = err ? "#f87171" : "#93a0b8"; }
  }

  function makeExtrudedTextTexture(text, accentHex) {
    const cv = document.createElement("canvas");
    cv.width = 768;
    cv.height = 256;
    const g = cv.getContext("2d");
    g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = "rgba(15, 23, 42, 0.9)";
    g.strokeStyle = accentHex;
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(24, 24, 720, 208, 28);
    g.fill();
    g.stroke();
    g.fillStyle = "#F8FAFC";
    g.font = "900 78px Inter, Arial Black, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(text || "STUDIO 3D").slice(0, 18), 384, 130);
    const tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    return tex;
  }

  function rebuildStageGeometry() {
    if (!THREE || !scene || !activeGroup) return;
    while (activeGroup.children.length > 0) {
      activeGroup.remove(activeGroup.children[0]);
    }
    const kind = document.getElementById("s3dObjSel")?.value || "extrude_text";
    const color = document.getElementById("s3dColorInp")?.value || "#38BDF8";
    const metal = Number(document.getElementById("s3dMetalNum")?.value || 75) / 100;
    const mat = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: Math.max(0.08, 1 - metal * 0.72) });

    if (loadedCustomModel) {
      activeGroup.add(loadedCustomModel.clone());
    } else if (kind === "torus_knot") {
      const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1.05, 0.34, 128, 24), mat);
      m.castShadow = true;
      activeGroup.add(m);
    } else if (kind === "floating_card") {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 0.22), mat);
      m.castShadow = true;
      activeGroup.add(m);
    } else if (kind === "sphere_cluster") {
      const offsets = [[-1.1, 0.2, 0], [0, -0.1, 0.5], [1.1, 0.3, -0.3]];
      for (const [ox, oy, oz] of offsets) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 24), mat);
        sp.position.set(ox, oy, oz);
        sp.castShadow = true;
        activeGroup.add(sp);
      }
    } else {
      const tex = makeExtrudedTextTexture(document.getElementById("s3dTextInp")?.value, color);
      const frontMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.28, metalness: 0.2 });
      const backMat = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: 0.3 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.32, 0.38), [backMat, backMat, backMat, backMat, frontMat, frontMat]);
      slab.castShadow = true;
      activeGroup.add(slab);
    }
  }

  async function initThreeStage() {
    const canvas = document.getElementById("s3dCanvas");
    if (!canvas) return;
    try {
      THREE = await import("three");
      const oc = await import("three/addons/controls/OrbitControls.js");
      const gl = await import("three/addons/loaders/GLTFLoader.js");
      OrbitControls = oc.OrbitControls;
      GLTFLoader = gl.GLTFLoader;

      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(760, 360, false);
      renderer.shadowMap.enabled = true;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(45, 760 / 360, 0.1, 100);
      camera.position.set(0, 1.1, 5.2);

      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.1);
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(3.5, 6, 4.5);
      key.castShadow = true;
      const rim = new THREE.DirectionalLight(0x38bdf8, 1.4);
      rim.position.set(-4, 2, -4);
      scene.add(hemi, key, rim);

      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.38 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.45;
      shadowPlane.receiveShadow = true;
      shadowPlane.name = "__shadowPlane";
      scene.add(shadowPlane);

      activeGroup = new THREE.Group();
      scene.add(activeGroup);
      rebuildStageGeometry();

      const loop = () => {
        if (!document.body.contains(canvas)) return;
        requestAnimationFrame(loop);
        if (document.hidden || container.classList.contains("hidden") || activeSub !== "stage") return;
        const spinRad = (Number(document.getElementById("s3dSpinNum")?.value || 0) * Math.PI) / 180;
        animTime += 0.016;
        if (activeGroup) activeGroup.rotation.y = animTime * spinRad;
        shadowPlane.visible = Boolean(document.getElementById("s3dShadowChk")?.checked);
        controls?.update();
        renderer.render(scene, camera);
      };
      loop();
    } catch (err) {
      setStageStatus(`WebGL Three.js fallback (${err.message}).`, true);
      const g = canvas.getContext("2d");
      if (g) {
        g.fillStyle = "#0b0e17";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.fillStyle = "#38bdf8";
        g.font = "700 18px Inter, sans-serif";
        g.fillText("3D Stage (WebGL unavailable in this context)", 40, 180);
      }
    }
  }

  ["s3dObjSel", "s3dTextInp", "s3dColorInp", "s3dMetalNum"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => {
      loadedCustomModel = null;
      rebuildStageGeometry();
    });
  });

  document.getElementById("s3dGlbFile")?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f || !GLTFLoader) return;
    const url = URL.createObjectURL(f);
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      loadedCustomModel = gltf.scene;
      const box = new THREE.Box3().setFromObject(loadedCustomModel);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      const maxDim = Math.max(0.01, sz.x, sz.y, sz.z);
      loadedCustomModel.scale.setScalar(2.4 / maxDim);
      const center = new THREE.Vector3();
      box.getCenter(center);
      loadedCustomModel.position.sub(center.multiplyScalar(2.4 / maxDim));
      rebuildStageGeometry();
      setStageStatus(`Loaded ${f.name} into 3D Stage.`);
    } catch (err) {
      setStageStatus(`GLB load error: ${err.message}`, true);
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  document.getElementById("s3dCamReadBtn")?.addEventListener("click", () => bridge.runWithActionLock("readCam", async () => {
    const d = await bridge.getJson("/api/modules/studio-3d-physics/stage/camera");
    if (!d.ok) return setStageStatus(d.error || "Read camera failed.", true);
    if (camera && controls && d.camera) {
      const scalePx = Math.max(180, (d.camera.width || 1920) * 0.22);
      const [px, py, pz] = d.camera.position || [960, 540, -1400];
      camera.position.set((px - (d.camera.width || 1920) * 0.5) / scalePx, -(py - (d.camera.height || 1080) * 0.5) / scalePx, -pz / scalePx);
      camera.fov = Number(d.camera.fov || 45);
      camera.updateProjectionMatrix();
      controls.update();
    }
    setStageStatus(`Synced Three.js view from EffectCraft (${d.camera?.cameraName || "Comp Default"}).`);
  }));

  document.getElementById("s3dCamPushBtn")?.addEventListener("click", () => bridge.runWithActionLock("pushCam", async () => {
    const pos = camera ? [camera.position.x, camera.position.y, camera.position.z] : [0, 1.1, 5.2];
    const tgt = controls ? [controls.target.x, controls.target.y, controls.target.z] : [0, 0, 0];
    const d = await bridge.postJson("/api/modules/studio-3d-physics/stage/camera", { position: pos, target: tgt, fov: camera?.fov || 45 });
    setStageStatus(d.ok ? d.message : (d.error || "Push failed."), !d.ok);
  }));

  document.getElementById("s3dRenderImportBtn")?.addEventListener("click", () => bridge.runWithActionLock("renderStage", async () => {
    if (!renderer || !scene || !camera || !THREE) return setStageStatus("3D WebGL renderer not active.", true);
    const frameCount = Math.max(1, Math.min(60, Number(document.getElementById("s3dFramesNum")?.value || 1)));
    const wantDepth = Boolean(document.getElementById("s3dDepthChk")?.checked);
    const spinRad = (Number(document.getElementById("s3dSpinNum")?.value || 45) * Math.PI) / 180;
    const beautyFrames = [];
    const depthFrames = [];
    const depthMat = wantDepth ? new THREE.MeshDepthMaterial() : null;
    const origRotY = activeGroup ? activeGroup.rotation.y : 0;

    for (let f = 0; f < frameCount; f++) {
      if (activeGroup) activeGroup.rotation.y = origRotY + (f / 30) * spinRad;
      scene.overrideMaterial = null;
      renderer.render(scene, camera);
      beautyFrames.push(renderer.domElement.toDataURL("image/png"));
      if (wantDepth && depthMat) {
        scene.overrideMaterial = depthMat;
        renderer.render(scene, camera);
        depthFrames.push(renderer.domElement.toDataURL("image/png"));
        scene.overrideMaterial = null;
      }
    }
    const d = await bridge.postJson("/api/modules/studio-3d-physics/stage/export-import", { beautyFrames, depthFrames });
    setStageStatus(d.ok ? d.message : (d.error || "3D render import failed."), !d.ok);
    bridge.pollStatus(true);
  }));

  initThreeStage();

  // === SUB-TAB B: Matter.js 2D Physics Sandbox & Baker ===
  let Matter = null;
  let physEngine = null;
  let physPlaying = true;
  let physBodiesMeta = [];
  let physCompSize = { width: 1920, height: 1080, frameRate: 30 };

  function setPhysStatus(msg, err = false) {
    const el = document.getElementById("physStatusLbl");
    if (el) { el.textContent = msg; el.style.color = err ? "#f87171" : "#93a0b8"; }
  }

  async function ensureMatterScript() {
    if (window.Matter) return window.Matter;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/api/modules/studio-3d-physics/vendor/matter.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load Matter.js"));
      document.head.appendChild(s);
    });
    return window.Matter;
  }

  function resetMatterWorld(customSpecs = null) {
    if (!Matter) return;
    const canvas = document.getElementById("physCanvas");
    const cw = canvas.width;
    const ch = canvas.height;
    physEngine = Matter.Engine.create();
    physEngine.gravity.y = Number(document.getElementById("physGravY")?.value ?? 1.0);
    physEngine.gravity.x = Number(document.getElementById("physGravX")?.value ?? 0.0);

    const walls = Boolean(document.getElementById("physWallsChk")?.checked);
    if (walls) {
      Matter.Composite.add(physEngine.world, [
        Matter.Bodies.rectangle(cw / 2, ch + 20, cw + 80, 44, { isStatic: true, restitution: 0.8 }),
        Matter.Bodies.rectangle(-20, ch / 2, 44, ch * 2, { isStatic: true }),
        Matter.Bodies.rectangle(cw + 20, ch / 2, 44, ch * 2, { isStatic: true })
      ]);
    }

    const specs = customSpecs || [
      { index: null, name: "Physics Block A", x: physCompSize.width * 0.35, y: physCompSize.height * 0.22, width: 220, height: 120, rotation: -8 },
      { index: null, name: "Physics Block B", x: physCompSize.width * 0.50, y: physCompSize.height * 0.16, width: 240, height: 120, rotation: 6 },
      { index: null, name: "Physics Block C", x: physCompSize.width * 0.65, y: physCompSize.height * 0.26, width: 200, height: 120, rotation: 12 }
    ];

    const sx = cw / Math.max(1, physCompSize.width);
    const sy = ch / Math.max(1, physCompSize.height);
    const rest = Number(document.getElementById("physRest")?.value ?? 0.68);
    const fric = Number(document.getElementById("physFric")?.value ?? 0.25);

    physBodiesMeta = specs.map((sp) => {
      const b = Matter.Bodies.rectangle(sp.x * sx, sp.y * sy, Math.max(24, sp.width * sx), Math.max(20, sp.height * sy), {
        restitution: rest,
        friction: fric,
        angle: ((sp.rotation || 0) * Math.PI) / 180
      });
      Matter.Composite.add(physEngine.world, b);
      return { body: b, spec: sp };
    });
  }

  let matterInitDone = false;
  async function ensureMatterInit() {
    if (matterInitDone) return;
    matterInitDone = true;
    try {
      Matter = await ensureMatterScript();
      resetMatterWorld();
      const canvas = document.getElementById("physCanvas");
      const g = canvas.getContext("2d");
      const drawLoop = () => {
        if (!document.body.contains(canvas)) return;
        requestAnimationFrame(drawLoop);
        if (document.hidden || container.classList.contains("hidden") || activeSub !== "physics" || !physEngine) return;
        if (physPlaying) Matter.Engine.update(physEngine, 1000 / 60);
        g.fillStyle = "#080b12";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.strokeStyle = "#1f2937";
        g.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
        for (const item of physBodiesMeta) {
          const b = item.body;
          g.beginPath();
          b.vertices.forEach((v, idx) => (idx === 0 ? g.moveTo(v.x, v.y) : g.lineTo(v.x, v.y)));
          g.closePath();
          g.fillStyle = item.spec.index ? "rgba(56, 189, 248, 0.35)" : "rgba(34, 197, 94, 0.30)";
          g.strokeStyle = item.spec.index ? "#38bdf8" : "#22c55e";
          g.lineWidth = 2;
          g.fill();
          g.stroke();
          g.fillStyle = "#f8fafc";
          g.font = "600 11px Inter, sans-serif";
          g.fillText(item.spec.name, b.position.x - 24, b.position.y + 4);
        }
      };
      drawLoop();
    } catch (err) {
      setPhysStatus(err.message, true);
    }
  }

  document.getElementById("physPullBtn")?.addEventListener("click", () => bridge.runWithActionLock("physPull", async () => {
    const d = await bridge.getJson("/api/modules/studio-3d-physics/physics/layers");
    if (!d.ok) return setPhysStatus(d.error || "Could not read comp layers.", true);
    if (d.comp) physCompSize = d.comp;
    if ((d.bodies || []).length > 0) {
      resetMatterWorld(d.bodies);
      setPhysStatus(`Pulled ${d.bodies.length} layer(s) into Matter.js simulation.`);
    } else {
      resetMatterWorld();
      setPhysStatus("Comp empty — loaded 3 demo physics layers (will spawn solids on bake).");
    }
  }));

  document.getElementById("physPlayBtn")?.addEventListener("click", () => { physPlaying = !physPlaying; });
  document.getElementById("physResetBtn")?.addEventListener("click", () => resetMatterWorld(physBodiesMeta.map((x) => x.spec)));
  document.getElementById("physChainBtn")?.addEventListener("click", () => {
    if (!Matter || !physEngine || physBodiesMeta.length < 2) return;
    for (let i = 0; i < physBodiesMeta.length - 1; i++) {
      Matter.Composite.add(physEngine.world, Matter.Constraint.create({
        bodyA: physBodiesMeta[i].body,
        bodyB: physBodiesMeta[i + 1].body,
        stiffness: 0.45,
        damping: 0.08
      }));
    }
    setPhysStatus("Linked rigid bodies with elastic spring constraints.");
  });
  document.getElementById("physExplodeBtn")?.addEventListener("click", () => {
    if (!Matter || !physBodiesMeta.length) return;
    const canvas = document.getElementById("physCanvas");
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.65;
    const force = Number(document.getElementById("physBlast")?.value || 4.5) * 0.04;
    for (const item of physBodiesMeta) {
      const b = item.body;
      const dx = b.position.x - cx;
      const dy = b.position.y - cy - 40;
      const dist = Math.max(25, Math.hypot(dx, dy));
      Matter.Body.applyForce(b, b.position, { x: (dx / dist) * force, y: (dy / dist) * force - force * 0.6 });
      Matter.Body.setAngularVelocity(b, ((dx >= 0 ? 1 : -1) * force) * 2.5);
    }
    setPhysStatus("Applied radial explosion impulse!");
  });

  document.getElementById("physBakeBtn")?.addEventListener("click", () => bridge.runWithActionLock("physBake", async () => {
    if (!Matter || !physEngine) return setPhysStatus("Open Physics sub-tab first.", true);
    const durSec = Math.max(0.5, Math.min(8, Number(document.getElementById("physDur")?.value || 3.0)));
    const fps = Number(physCompSize.frameRate || 30);
    const totalFrames = Math.max(2, Math.round(durSec * fps));
    const canvas = document.getElementById("physCanvas");
    const invX = physCompSize.width / canvas.width;
    const invY = physCompSize.height / canvas.height;

    const specsSnapshot = physBodiesMeta.map((x) => x.spec);
    resetMatterWorld(specsSnapshot);
    const tracks = physBodiesMeta.map((m) => ({
      layerIndex: m.spec.index,
      name: m.spec.name,
      width: m.spec.width,
      height: m.spec.height,
      frames: []
    }));

    const subStepsPerFrame = Math.max(1, Math.round(60 / fps));
    const dt = (1000 / fps) / subStepsPerFrame;
    for (let f = 0; f <= totalFrames; f++) {
      const tSec = f / fps;
      for (let i = 0; i < physBodiesMeta.length; i++) {
        const b = physBodiesMeta[i].body;
        tracks[i].frames.push({
          t: Number(tSec.toFixed(4)),
          x: Number((b.position.x * invX).toFixed(2)),
          y: Number((b.position.y * invY).toFixed(2)),
          deg: Number(((b.angle * 180) / Math.PI).toFixed(2))
        });
      }
      for (let s = 0; s < subStepsPerFrame; s++) Matter.Engine.update(physEngine, dt);
    }

    const d = await bridge.postJson("/api/modules/studio-3d-physics/physics/bake", { tracks });
    setPhysStatus(d.ok ? d.message : (d.error || "Physics bake failed."), !d.ok);
    bridge.pollStatus(true);
  }));

  // === SUB-TAB C: 2D Character Auto-Rigger ===
  function setCharStatus(msg, err = false) {
    const el = document.getElementById("charStatusLbl");
    if (el) { el.textContent = msg; el.style.color = err ? "#f87171" : "#93a0b8"; }
  }

  async function refreshCharacterLayers() {
    const res = await bridge.getJson("/api/modules/studio-3d-physics/character/layers").catch(() => null);
    const layers = res?.ok ? (res.layers || []) : [];
    const roleHints = {
      chBodySel: /body|torso|base/i,
      chHeadSel: /head|face/i,
      chHairSel: /hair|bang|cape|cloth/i,
      chEyesSel: /eye/i,
      chMouthSel: /mouth|lip/i,
      chArmsSel: /arm|hand|prop/i
    };
    for (const [selId, rx] of Object.entries(roleHints)) {
      const sel = document.getElementById(selId);
      if (!sel) continue;
      sel.innerHTML = `<option value="None">(Auto / None)</option>` +
        layers.map((l) => `<option value="${l.name}">${l.index}. ${l.name}</option>`).join("");
      const match = layers.find((l) => rx.test(l.name));
      if (match) sel.value = match.name;
    }
    if (res?.ok) setCharStatus(`Scanned "${res.compName}" (${layers.length} layer(s)).`);
  }

  document.getElementById("charInspectBtn")?.addEventListener("click", () => bridge.runWithActionLock("charScan", refreshCharacterLayers));
  document.getElementById("chBuildRigBtn")?.addEventListener("click", () => bridge.runWithActionLock("charRig", async () => {
    const payload = {
      roles: {
        baseBody: document.getElementById("chBodySel")?.value || "None",
        head: document.getElementById("chHeadSel")?.value || "None",
        hair: document.getElementById("chHairSel")?.value || "None",
        eyes: document.getElementById("chEyesSel")?.value || "None",
        mouth: document.getElementById("chMouthSel")?.value || "None",
        arms: document.getElementById("chArmsSel")?.value || "None"
      },
      cleanupMatte: Boolean(document.getElementById("chMatteChk")?.checked),
      snapAnchors: Boolean(document.getElementById("chAnchorChk")?.checked),
      hairSpring: Boolean(document.getElementById("chSpringChk")?.checked),
      hairDamping: Number(document.getElementById("chHairDamp")?.value || 68),
      autoBlink: Boolean(document.getElementById("chBlinkChk")?.checked),
      blinkIntervalSec: Number(document.getElementById("chBlinkSec")?.value || 3.2),
      addTurn360: Boolean(document.getElementById("chTurnChk")?.checked),
      turnAngleDeg: Number(document.getElementById("chTurnDeg")?.value || 0),
      enableLipSync: Boolean(document.getElementById("chLipChk")?.checked)
    };
    const d = await bridge.postJson("/api/modules/studio-3d-physics/character/rig", payload);
    setCharStatus(d.ok ? d.message : (d.error || "Character auto-rig failed."), !d.ok);
    bridge.pollStatus(true);
  }));
}
