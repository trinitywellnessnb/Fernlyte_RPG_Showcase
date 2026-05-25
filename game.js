(() => {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    console.error("Fernlyte: canvas element not found.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Fernlyte: unable to acquire 2D rendering context.");
    return;
  }

  const CONTROL_KEYS = [
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
    "Space",
    "KeyE",
    "KeyV",
    "KeyR",
    "Enter",
    "Escape",
  ];

  const SCROLL_BLOCK_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"]);
  const PHASE_LABEL = "Phase 05 - Enemy Contact and Battle Transition";
  const GAME_MODES = Object.freeze({
    exploration: "exploration",
    battleTransition: "battleTransition",
    battle: "battle",
  });
  const DROP_THROUGH_NUDGE_Y = 8;
  const DROP_THROUGH_SPEED = 120;
  const CRAWL_SPEED = 140;
  const BATTLE_TRANSITION_DURATION_MS = 720;
  const ENCOUNTER_COOLDOWN_MS = 500;

  const inputState = {
    keys: Object.fromEntries(CONTROL_KEYS.map((key) => [key, false])),
    lastChanged: null,
    isPressed(code) {
      return this.keys[code] === true;
    },
  };

  const levelPlatforms = [
    { id: "start-ground", kind: "ground", x: 0, y: 472, width: 420, height: 88, canDropThrough: false },
    { id: "gap-landing", kind: "ground", x: 540, y: 472, width: 360, height: 88, canDropThrough: false },
    { id: "root-low", kind: "root", x: 650, y: 392, width: 190, height: 26, canDropThrough: true },
    { id: "root-high", kind: "root", x: 850, y: 332, width: 170, height: 26, canDropThrough: true },
    { id: "mushroom-step-a", kind: "mushroom", x: 1060, y: 382, width: 150, height: 24, canDropThrough: true },
    { id: "middle-ground", kind: "ground", x: 1040, y: 472, width: 360, height: 88, canDropThrough: false },
    { id: "mushroom-step-b", kind: "mushroom", x: 1260, y: 318, width: 155, height: 24, canDropThrough: true },
    { id: "root-bridge", kind: "root", x: 1460, y: 374, width: 180, height: 26, canDropThrough: true },
    { id: "hollow-floor", kind: "ground", x: 1540, y: 472, width: 430, height: 88, canDropThrough: false },
    { id: "vertical-root", kind: "root", x: 1700, y: 316, width: 170, height: 26, canDropThrough: true },
    { id: "capstone-mushroom", kind: "mushroom", x: 1900, y: 260, width: 145, height: 24, canDropThrough: true },
    { id: "final-ground", kind: "ground", x: 2140, y: 472, width: 520, height: 88, canDropThrough: false },
    { id: "boss-threshold", kind: "boss", x: 2300, y: 404, width: 230, height: 28, canDropThrough: false },
  ];

  const interactionZones = [
    {
      id: "entry-switch",
      type: "switch",
      x: 575,
      y: 444,
      width: 54,
      height: 28,
      activation: "interact",
      label: "Root gate switch",
    },
    {
      id: "root-gate",
      type: "door",
      x: 835,
      y: 120,
      width: 28,
      height: 352,
      opensWhen: ["entry-switch"],
      label: "Root gate",
    },
    {
      id: "hollow-trigger",
      type: "trigger",
      x: 1760,
      y: 444,
      width: 76,
      height: 28,
      activation: "contact",
      label: "Threshold pressure root",
    },
    {
      id: "threshold-gate",
      type: "door",
      x: 2256,
      y: 150,
      width: 28,
      height: 322,
      opensWhen: ["hollow-trigger"],
      label: "Threshold gate",
    },
    {
      id: "vine-rise",
      type: "vine",
      x: 1125,
      y: 202,
      width: 34,
      height: 270,
      climbSpeed: 215,
      label: "Climbable vine",
    },
    {
      id: "root-ladder",
      type: "ladder",
      x: 1490,
      y: 212,
      width: 42,
      height: 260,
      climbSpeed: 205,
      label: "Root ladder",
    },
    {
      id: "hollow-wall",
      type: "climbable-wall",
      x: 2028,
      y: 164,
      width: 34,
      height: 308,
      climbSpeed: 185,
      label: "Grippable wall",
    },
    {
      id: "shallow-pool",
      type: "water",
      x: 2142,
      y: 392,
      width: 110,
      height: 80,
      gravityScale: 0.18,
      movementScale: 0.64,
      maxFallSpeed: 135,
      swimStrength: 330,
      label: "Water",
    },
    {
      id: "spore-updraft",
      type: "wind",
      x: 1270,
      y: 212,
      width: 76,
      height: 260,
      accelerationX: 0,
      accelerationY: -2850,
      label: "Wind jet",
    },
    {
      id: "start-gap-thorns",
      type: "hazard",
      x: 420,
      y: 500,
      width: 120,
      height: 170,
      label: "Thorn pit",
    },
    {
      id: "middle-gap-thorns",
      type: "hazard",
      x: 900,
      y: 500,
      width: 140,
      height: 170,
      label: "Thorn pit",
    },
    {
      id: "hollow-gap-thorns",
      type: "hazard",
      x: 1970,
      y: 500,
      width: 170,
      height: 170,
      label: "Thorn pit",
    },
  ];

  const enemyPlaceholders = [
    {
      id: "blight-squirrel",
      label: "Blight Squirrel Placeholder",
      speciesBase: "squirrel",
      corruptionTheme: "acorn_blight",
      habitatTags: ["forest_floor", "roots", "acorn_hollow"],
      movementArchetype: "bounded_ground_roam",
      behaviorArchetype: "contact_encounter",
      x: 690,
      y: 352,
      width: 46,
      height: 40,
      spawnX: 690,
      spawnY: 352,
      roamMinX: 660,
      roamMaxX: 792,
      active: true,
      defeated: false,
      contactEnabled: true,
      battleTransitionType: "contact_zoom",
      moveDirection: 1,
      moveSpeed: 46,
      hoverElapsed: 0,
    },
    {
      id: "gloom-moth",
      label: "Gloom Moth Placeholder",
      speciesBase: "moth",
      corruptionTheme: "hollow_gloom",
      habitatTags: ["air", "canopy", "acorn_hollow"],
      movementArchetype: "bounded_flight_hover",
      behaviorArchetype: "contact_encounter",
      x: 1300,
      y: 262,
      width: 52,
      height: 32,
      spawnX: 1300,
      spawnY: 262,
      roamMinX: 1242,
      roamMaxX: 1382,
      active: true,
      defeated: false,
      contactEnabled: true,
      battleTransitionType: "contact_zoom",
      moveDirection: -1,
      moveSpeed: 38,
      hoverElapsed: 0,
    },
    {
      id: "false-vine",
      label: "False Vine Placeholder",
      speciesBase: "vine",
      corruptionTheme: "root_mimicry",
      habitatTags: ["climbable", "tree", "roots", "acorn_hollow"],
      movementArchetype: "stationary_mimic",
      behaviorArchetype: "contact_encounter_mimic",
      x: 1128,
      y: 238,
      width: 28,
      height: 154,
      spawnX: 1128,
      spawnY: 238,
      roamMinX: null,
      roamMaxX: null,
      active: true,
      defeated: false,
      contactEnabled: true,
      battleTransitionType: "contact_zoom",
      moveDirection: 0,
      moveSpeed: 0,
      hoverElapsed: 0,
    },
  ];

  const gameState = {
    phaseLabel: PHASE_LABEL,
    gameMode: GAME_MODES.exploration,
    frame: 0,
    elapsedMs: 0,
    deltaMs: 0,
    debug: true,
    canvas: {
      width: canvas.width,
      height: canvas.height,
    },
    world: {
      width: 2660,
      height: 740,
      spawnX: 180,
      spawnY: 472 - 72,
      fallResetY: 840,
      bossArea: {
        x: 2260,
        y: 316,
        width: 360,
        height: 156,
      },
    },
    camera: {
      x: 0,
      y: 0,
      width: canvas.width,
      height: canvas.height,
    },
    player: {
      x: 180,
      y: 472 - 72,
      width: 44,
      height: 72,
      velocityX: 0,
      velocityY: 0,
      speed: 320,
      jumpStrength: 760,
      gravity: 1850,
      isGrounded: true,
      isCrouching: false,
      isCrawling: false,
      isClimbing: false,
      activeClimbableId: null,
      isInWater: false,
      activeWindId: null,
      blockedDoorId: null,
      facing: "right",
      currentPlatformId: "start-ground",
      isInBossArea: false,
    },
    platforms: levelPlatforms,
    interactionZones,
    enemies: enemyPlaceholders,
    interactions: {
      activeIds: new Set(),
      contactIds: [],
      prompt: null,
      lastActivatedId: null,
      lastResetBy: "none",
    },
    input: inputState,
    wasJumpPressedLastFrame: false,
    wasInteractPressedLastFrame: false,
    wasVictoryPressedLastFrame: false,
    wasRunPressedLastFrame: false,
    dropThroughPlatformId: null,
    lastDropThroughPlatformId: null,
    battleTransitionTimer: 0,
    battleTransitionProgress: 0,
    battleTransitionDuration: BATTLE_TRANSITION_DURATION_MS,
    currentEncounterEnemyId: null,
    currentEncounterEnemyLabel: null,
    fernPositionAtContact: null,
    enemyPositionAtContact: null,
    fernCenterXAtContact: null,
    enemyCenterXAtContact: null,
    battlefieldPlayerSide: "none",
    battlefieldEnemySide: "none",
    playerBattleFacing: "none",
    enemyBattleFacing: "none",
    lastBattleResult: "none",
    encounterCooldown: 0,
    ignoredEncounterId: null,
    lastTimestamp: 0,
    isRunning: false,
  };

  function setKeyState(code, isPressed) {
    if (!(code in inputState.keys)) return;
    inputState.keys[code] = isPressed;
    inputState.lastChanged = code;
  }

  function onKeyDown(event) {
    if (!(event.code in inputState.keys)) return;
    setKeyState(event.code, true);
    if (SCROLL_BLOCK_KEYS.has(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    if (!(event.code in inputState.keys)) return;
    setKeyState(event.code, false);
    if (SCROLL_BLOCK_KEYS.has(event.code)) {
      event.preventDefault();
    }
  }

  function clearInputState() {
    for (const code of CONTROL_KEYS) {
      inputState.keys[code] = false;
    }
    inputState.lastChanged = null;
    gameState.wasJumpPressedLastFrame = false;
    gameState.wasInteractPressedLastFrame = false;
    gameState.wasVictoryPressedLastFrame = false;
    gameState.wasRunPressedLastFrame = false;
  }

  function onWindowBlur() {
    clearInputState();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      clearInputState();
    }
  }

  function setupInput() {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  function init() {
    ctx.imageSmoothingEnabled = false;
    setupInput();
    resetPlayerToSpawn("initial spawn");
    gameState.isRunning = true;
    gameState.lastTimestamp = performance.now();
    requestAnimationFrame(loop);
  }

  function resetPlayerToSpawn(reason) {
    const { player, world } = gameState;
    player.x = world.spawnX;
    player.y = world.spawnY;
    player.velocityX = 0;
    player.velocityY = 0;
    player.isGrounded = true;
    player.isCrouching = false;
    player.isCrawling = false;
    player.isClimbing = false;
    player.activeClimbableId = null;
    player.isInWater = false;
    player.activeWindId = null;
    player.blockedDoorId = null;
    player.facing = "right";
    player.currentPlatformId = "start-ground";
    player.isInBossArea = false;
    gameState.dropThroughPlatformId = null;
    gameState.lastDropThroughPlatformId = null;
    gameState.interactions.contactIds = [];
    gameState.interactions.prompt = null;
    gameState.interactions.lastResetBy = reason;
  }

  function rectanglesOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function findPlatformById(id) {
    return gameState.platforms.find((platform) => platform.id === id) ?? null;
  }

  function findInteractionZoneById(id) {
    return gameState.interactionZones.find((zone) => zone.id === id) ?? null;
  }

  function findEnemyById(id) {
    return gameState.enemies.find((enemy) => enemy.id === id) ?? null;
  }

  function getContactZones() {
    return gameState.interactions.contactIds
      .map((id) => findInteractionZoneById(id))
      .filter((zone) => zone !== null);
  }

  function isDoorOpen(door) {
    return door.opensWhen.some((zoneId) => gameState.interactions.activeIds.has(zoneId));
  }

  function activateZone(zone) {
    if (gameState.interactions.activeIds.has(zone.id)) return;
    gameState.interactions.activeIds.add(zone.id);
    gameState.interactions.lastActivatedId = zone.id;
  }

  function updateInteractionContacts() {
    const { player, interactionZones: zones, interactions } = gameState;
    const contacts = zones.filter((zone) => zone.type !== "door" && rectanglesOverlap(player, zone));
    interactions.contactIds = contacts.map((zone) => zone.id);

    const waterZone = contacts.find((zone) => zone.type === "water") ?? null;
    const windZone = contacts.find((zone) => zone.type === "wind") ?? null;
    player.isInWater = waterZone !== null;
    player.activeWindId = windZone?.id ?? null;

    if (player.activeClimbableId && !contacts.some((zone) => zone.id === player.activeClimbableId)) {
      player.isClimbing = false;
      player.activeClimbableId = null;
    }

    const pendingSwitch = contacts.find(
      (zone) => zone.type === "switch" && !interactions.activeIds.has(zone.id),
    );
    interactions.prompt = pendingSwitch ? `Press E: ${pendingSwitch.label}` : null;
  }

  function updateActivators(newlyPressedInteract) {
    for (const zone of getContactZones()) {
      if (zone.type === "trigger" && zone.activation === "contact") {
        activateZone(zone);
      }

      if (zone.type === "switch" && zone.activation === "interact" && newlyPressedInteract) {
        activateZone(zone);
      }
    }
  }

  function updateEnemyPlaceholders(dt) {
    for (const enemy of gameState.enemies) {
      if (!enemy.active || enemy.defeated) continue;

      if (enemy.movementArchetype === "bounded_ground_roam" || enemy.movementArchetype === "bounded_flight_hover") {
        enemy.x += enemy.moveDirection * enemy.moveSpeed * dt;

        if (enemy.x <= enemy.roamMinX) {
          enemy.x = enemy.roamMinX;
          enemy.moveDirection = 1;
        } else if (enemy.x >= enemy.roamMaxX) {
          enemy.x = enemy.roamMaxX;
          enemy.moveDirection = -1;
        }
      }

      if (enemy.movementArchetype === "bounded_flight_hover") {
        enemy.hoverElapsed += dt;
        enemy.y = enemy.spawnY + Math.sin(enemy.hoverElapsed * 3.2) * 12;
      }
    }
  }

  function clearCurrentEncounterState() {
    gameState.currentEncounterEnemyId = null;
    gameState.currentEncounterEnemyLabel = null;
    gameState.fernPositionAtContact = null;
    gameState.enemyPositionAtContact = null;
    gameState.fernCenterXAtContact = null;
    gameState.enemyCenterXAtContact = null;
    gameState.battlefieldPlayerSide = "none";
    gameState.battlefieldEnemySide = "none";
    gameState.playerBattleFacing = "none";
    gameState.enemyBattleFacing = "none";
  }

  function startBattleTransition(enemy) {
    if (gameState.gameMode !== GAME_MODES.exploration || !enemy.active || enemy.defeated) return;

    const { player } = gameState;
    const fernCenterX = player.x + player.width / 2;
    const enemyCenterX = enemy.x + enemy.width / 2;
    const fernStartsOnLeft = fernCenterX <= enemyCenterX;

    gameState.gameMode = GAME_MODES.battleTransition;
    gameState.battleTransitionTimer = 0;
    gameState.battleTransitionProgress = 0;
    gameState.currentEncounterEnemyId = enemy.id;
    gameState.currentEncounterEnemyLabel = enemy.label;
    gameState.fernPositionAtContact = { x: player.x, y: player.y };
    gameState.enemyPositionAtContact = { x: enemy.x, y: enemy.y };
    gameState.fernCenterXAtContact = fernCenterX;
    gameState.enemyCenterXAtContact = enemyCenterX;
    gameState.battlefieldPlayerSide = fernStartsOnLeft ? "left" : "right";
    gameState.battlefieldEnemySide = fernStartsOnLeft ? "right" : "left";
    gameState.playerBattleFacing = fernStartsOnLeft ? "right" : "left";
    gameState.enemyBattleFacing = fernStartsOnLeft ? "left" : "right";
    gameState.encounterCooldown = 0;
    gameState.interactions.prompt = null;

    player.velocityX = 0;
    player.velocityY = 0;
    player.isClimbing = false;
    player.activeClimbableId = null;
  }

  function updateEncounterCooldown(deltaMs) {
    gameState.encounterCooldown = Math.max(0, gameState.encounterCooldown - deltaMs);

    if (!gameState.ignoredEncounterId) return;

    const ignoredEnemy = findEnemyById(gameState.ignoredEncounterId);
    if (!ignoredEnemy || !ignoredEnemy.active || !rectanglesOverlap(gameState.player, ignoredEnemy)) {
      gameState.ignoredEncounterId = null;
    }
  }

  function tryStartEnemyEncounter() {
    for (const enemy of gameState.enemies) {
      const canStartEncounter =
        enemy.active &&
        !enemy.defeated &&
        enemy.contactEnabled &&
        gameState.encounterCooldown <= 0 &&
        enemy.id !== gameState.ignoredEncounterId;

      if (canStartEncounter && rectanglesOverlap(gameState.player, enemy)) {
        startBattleTransition(enemy);
        return true;
      }
    }

    return false;
  }

  function updateBattleTransition(deltaMs) {
    gameState.battleTransitionTimer = Math.min(
      gameState.battleTransitionDuration,
      gameState.battleTransitionTimer + deltaMs,
    );
    gameState.battleTransitionProgress =
      gameState.battleTransitionTimer / gameState.battleTransitionDuration;

    if (gameState.battleTransitionTimer >= gameState.battleTransitionDuration) {
      gameState.gameMode = GAME_MODES.battle;
    }
  }

  function calculatePrototypeEscapeSuccess() {
    // Later RPG phases replace this with level, stat, buff, debuff, and encounter-condition logic.
    return true;
  }

  function returnToExploration(result) {
    const enemy = findEnemyById(gameState.currentEncounterEnemyId);

    if (result === "victory" && enemy) {
      enemy.defeated = true;
      enemy.active = false;
      enemy.contactEnabled = false;
    }

    gameState.lastBattleResult = result;
    gameState.gameMode = GAME_MODES.exploration;
    gameState.battleTransitionTimer = 0;
    gameState.battleTransitionProgress = 0;
    gameState.encounterCooldown = ENCOUNTER_COOLDOWN_MS;
    gameState.ignoredEncounterId = enemy && enemy.active ? enemy.id : null;
    clearCurrentEncounterState();
  }

  function resolvePrototypeVictory() {
    returnToExploration("victory");
  }

  function attemptPrototypeRun() {
    if (calculatePrototypeEscapeSuccess()) {
      returnToExploration("run");
    }
  }

  function startDropThroughCurrentPlatform() {
    const { player } = gameState;
    const currentPlatform = findPlatformById(player.currentPlatformId);

    if (!currentPlatform || !currentPlatform.canDropThrough) return false;

    gameState.dropThroughPlatformId = currentPlatform.id;
    gameState.lastDropThroughPlatformId = currentPlatform.id;
    player.isGrounded = false;
    player.isCrouching = false;
    player.isCrawling = false;
    player.isClimbing = false;
    player.activeClimbableId = null;
    player.currentPlatformId = null;
    player.velocityY = Math.max(player.velocityY, DROP_THROUGH_SPEED);
    player.y += DROP_THROUGH_NUDGE_Y;
    return true;
  }

  function updateDropThroughState() {
    const { player, dropThroughPlatformId } = gameState;
    if (!dropThroughPlatformId) return;

    const ignoredPlatform = findPlatformById(dropThroughPlatformId);
    if (!ignoredPlatform) {
      gameState.dropThroughPlatformId = null;
      return;
    }

    const playerTop = player.y;
    const playerBottom = player.y + player.height;
    const hasClearedPlatform = playerTop > ignoredPlatform.y + ignoredPlatform.height || playerBottom < ignoredPlatform.y;

    if (hasClearedPlatform) {
      gameState.dropThroughPlatformId = null;
    }
  }

  function updatePosture(downPressed, horizontalDirection) {
    const { player } = gameState;
    const isGroundedAndNotDropping =
      player.isGrounded && !gameState.dropThroughPlatformId && !player.isClimbing;
    player.isCrouching = downPressed && isGroundedAndNotDropping && horizontalDirection === 0;
    player.isCrawling = downPressed && isGroundedAndNotDropping && horizontalDirection !== 0;
  }

  function updateMovement(dt) {
    const { player, world } = gameState;

    const moveLeft = inputState.isPressed("ArrowLeft") || inputState.isPressed("KeyA");
    const moveRight = inputState.isPressed("ArrowRight") || inputState.isPressed("KeyD");
    const upwardPressed = inputState.isPressed("ArrowUp") || inputState.isPressed("KeyW");
    const jumpPressed = inputState.isPressed("Space") || upwardPressed;
    const downPressed = inputState.isPressed("ArrowDown") || inputState.isPressed("KeyS");
    const newlyPressedJump = jumpPressed && !gameState.wasJumpPressedLastFrame;
    const horizontalDirection = moveLeft && !moveRight ? -1 : moveRight && !moveLeft ? 1 : 0;
    const wantsToDropThrough = downPressed && newlyPressedJump;
    const contacts = getContactZones();
    const waterZone = contacts.find((zone) => zone.type === "water") ?? null;
    const windZone = contacts.find((zone) => zone.type === "wind") ?? null;
    const climbableZone = contacts.find(
      (zone) => zone.type === "vine" || zone.type === "ladder" || zone.type === "climbable-wall",
    ) ?? null;
    const verticalDirection = upwardPressed && !downPressed ? -1 : downPressed && !upwardPressed ? 1 : 0;
    const wantsToUseClimbable =
      climbableZone !== null &&
      !inputState.isPressed("Space") &&
      horizontalDirection === 0 &&
      (upwardPressed || player.isClimbing);

    player.velocityX = 0;
    if (horizontalDirection !== 0) {
      const movementSpeed = downPressed && player.isGrounded ? CRAWL_SPEED : player.speed;
      player.velocityX = horizontalDirection * movementSpeed * (waterZone?.movementScale ?? 1);
      player.facing = horizontalDirection < 0 ? "left" : "right";
    }

    if (wantsToDropThrough && player.isGrounded) {
      startDropThroughCurrentPlatform();
    } else if (wantsToUseClimbable) {
      player.isClimbing = true;
      player.activeClimbableId = climbableZone.id;
      player.isGrounded = false;
      player.isCrouching = false;
      player.isCrawling = false;
      player.currentPlatformId = null;
      player.velocityY = verticalDirection * climbableZone.climbSpeed;
    } else if (newlyPressedJump && waterZone) {
      player.isClimbing = false;
      player.activeClimbableId = null;
      player.velocityY = -waterZone.swimStrength;
      player.isGrounded = false;
      player.currentPlatformId = null;
    } else if (newlyPressedJump && player.isGrounded) {
      player.isClimbing = false;
      player.activeClimbableId = null;
      player.velocityY = -player.jumpStrength;
      player.isGrounded = false;
      player.isCrouching = false;
      player.isCrawling = false;
      player.currentPlatformId = null;
    } else if (!wantsToUseClimbable) {
      player.isClimbing = false;
      player.activeClimbableId = null;
    }

    updatePosture(downPressed, horizontalDirection);

    if (!player.isClimbing) {
      player.velocityY += player.gravity * (waterZone?.gravityScale ?? 1) * dt;
      if (waterZone) {
        player.velocityY = Math.min(player.velocityY, waterZone.maxFallSpeed);
      }
      if (windZone) {
        player.velocityX += windZone.accelerationX * dt;
        player.velocityY += windZone.accelerationY * dt;
      }
    }

    const previousX = player.x;
    player.x += player.velocityX * dt;
    player.x = Math.max(0, Math.min(world.width - player.width, player.x));
    resolveClosedDoorCollision(previousX);

    const previousBottom = player.y + player.height;
    player.y += player.velocityY * dt;
    updateDropThroughState();
    updatePlatformCollision(previousBottom);
    updatePosture(downPressed, horizontalDirection);

    if (player.y > world.fallResetY) {
      resetPlayerToSpawn("fall reset");
    }

    gameState.wasJumpPressedLastFrame = jumpPressed;
  }

  function resolveClosedDoorCollision(previousX) {
    const { player, interactionZones: zones } = gameState;
    player.blockedDoorId = null;

    for (const door of zones.filter((zone) => zone.type === "door")) {
      if (isDoorOpen(door) || !rectanglesOverlap(player, door)) continue;

      if (player.velocityX > 0 && previousX + player.width <= door.x) {
        player.x = door.x - player.width;
      } else if (player.velocityX < 0 && previousX >= door.x + door.width) {
        player.x = door.x + door.width;
      } else {
        const pushLeft = Math.abs(player.x + player.width - door.x);
        const pushRight = Math.abs(door.x + door.width - player.x);
        player.x = pushLeft < pushRight ? door.x - player.width : door.x + door.width;
      }

      player.velocityX = 0;
      player.blockedDoorId = door.id;
      return;
    }
  }

  function resolveHazardContacts() {
    const hazard = getContactZones().find((zone) => zone.type === "hazard");
    if (!hazard) return false;
    resetPlayerToSpawn(hazard.label);
    return true;
  }

  function updatePlatformCollision(previousBottom) {
    const { player, platforms, dropThroughPlatformId } = gameState;
    player.isGrounded = false;
    player.currentPlatformId = null;

    if (player.velocityY < 0) return;

    const playerRect = {
      x: player.x,
      y: player.y,
      width: player.width,
      height: player.height,
    };

    for (const platform of platforms) {
      if (platform.id === dropThroughPlatformId) continue;

      const playerBottom = player.y + player.height;
      const horizontalOverlap = playerRect.x < platform.x + platform.width && playerRect.x + playerRect.width > platform.x;
      const crossedPlatformTop = previousBottom <= platform.y && playerBottom >= platform.y;

      if (horizontalOverlap && crossedPlatformTop) {
        player.y = platform.y - player.height;
        player.velocityY = 0;
        player.isGrounded = true;
        player.currentPlatformId = platform.id;
        return;
      }
    }
  }

  function updateBossAreaFlag() {
    const { player, world } = gameState;
    player.isInBossArea = rectanglesOverlap(player, world.bossArea);
  }

  function updateCamera() {
    const { player, camera, world } = gameState;
    const targetX = player.x + player.width / 2 - camera.width / 2;
    const targetY = player.y + player.height / 2 - camera.height / 2;
    const maxCameraX = Math.max(0, world.width - camera.width);
    const maxCameraY = Math.max(0, world.height - camera.height);

    camera.x = Math.max(0, Math.min(maxCameraX, targetX));
    camera.y = Math.max(0, Math.min(maxCameraY, targetY));
  }

  function update(deltaMs) {
    gameState.deltaMs = deltaMs;
    gameState.elapsedMs += deltaMs;
    gameState.frame += 1;

    const interactPressed = inputState.isPressed("KeyE");
    const victoryPressed = inputState.isPressed("KeyV");
    const runPressed = inputState.isPressed("KeyR") || inputState.isPressed("Escape");
    const newlyPressedInteract = interactPressed && !gameState.wasInteractPressedLastFrame;
    const newlyPressedVictory = victoryPressed && !gameState.wasVictoryPressedLastFrame;
    const newlyPressedRun = runPressed && !gameState.wasRunPressedLastFrame;

    if (gameState.gameMode === GAME_MODES.battleTransition) {
      updateBattleTransition(deltaMs);
      gameState.wasJumpPressedLastFrame =
        inputState.isPressed("Space") || inputState.isPressed("ArrowUp") || inputState.isPressed("KeyW");
    } else if (gameState.gameMode === GAME_MODES.battle) {
      if (newlyPressedVictory) {
        resolvePrototypeVictory();
      } else if (newlyPressedRun) {
        attemptPrototypeRun();
      }

      gameState.wasJumpPressedLastFrame =
        inputState.isPressed("Space") || inputState.isPressed("ArrowUp") || inputState.isPressed("KeyW");
    } else {
      const dt = deltaMs / 1000;

      updateEncounterCooldown(deltaMs);
      updateInteractionContacts();
      updateActivators(newlyPressedInteract);
      updateMovement(dt);
      updateInteractionContacts();
      updateActivators(newlyPressedInteract);

      if (resolveHazardContacts()) {
        updateInteractionContacts();
      }

      updateEnemyPlaceholders(dt);
      updateBossAreaFlag();
      updateCamera();
      tryStartEnemyEncounter();
    }

    gameState.wasInteractPressedLastFrame = interactPressed;
    gameState.wasVictoryPressedLastFrame = victoryPressed;
    gameState.wasRunPressedLastFrame = runPressed;
  }

  function renderInputDebug() {
    const activeKeys = CONTROL_KEYS.filter((key) => inputState.isPressed(key));
    const activeLabel = activeKeys.length > 0 ? activeKeys.join(", ") : "none";

    const { player, camera, platforms, interactionZones: zones, interactions, enemies } = gameState;
    const currentPlatform = findPlatformById(player.currentPlatformId);
    const dropLabel = currentPlatform ? currentPlatform.canDropThrough : false;
    const contactLabel = interactions.contactIds.length > 0 ? interactions.contactIds.join(", ") : "none";
    const activatedLabel =
      interactions.activeIds.size > 0 ? Array.from(interactions.activeIds).join(", ") : "none";
    const openDoorCount = zones.filter((zone) => zone.type === "door" && isDoorOpen(zone)).length;
    const environmentLabel = player.isClimbing
      ? `climbing ${player.activeClimbableId}`
      : player.isInWater
        ? "water"
        : player.activeWindId ?? "none";
    const postureLabel = player.isCrawling ? "crawl" : player.isCrouching ? "crouch" : "stand";
    const activeEnemyIds = enemies.filter((enemy) => enemy.active).map((enemy) => enemy.id);
    const defeatedEnemyIds = enemies.filter((enemy) => enemy.defeated).map((enemy) => enemy.id);
    const movementLines = [
      `gameMode: ${gameState.gameMode}`,
      `frame: ${gameState.frame} | delta: ${gameState.deltaMs.toFixed(2)}ms`,
      `inputs: ${activeLabel}`,
      `player: ${player.x.toFixed(1)}, ${player.y.toFixed(1)}`,
      `velocity: ${player.velocityX.toFixed(1)}, ${player.velocityY.toFixed(1)}`,
      `grounded: ${player.isGrounded} on ${player.currentPlatformId ?? "none"}`,
      `posture: ${postureLabel} | facing: ${player.facing}`,
      `drop-through: ${dropLabel} | ignored platform: ${gameState.dropThroughPlatformId ?? "none"}`,
      `camera: ${camera.x.toFixed(1)}, ${camera.y.toFixed(1)} | platforms: ${platforms.length}`,
      `boss area: ${player.isInBossArea}`,
    ];
    const environmentLines = [
      `interaction contacts: ${contactLabel}`,
      `active zones: ${activatedLabel}`,
      `zones: ${zones.length} | doors open: ${openDoorCount}/2`,
      `blocked door: ${player.blockedDoorId ?? "none"}`,
      `environment: ${environmentLabel}`,
      `last activation: ${interactions.lastActivatedId ?? "none"}`,
      `last reset: ${interactions.lastResetBy}`,
      `enemy count: ${enemies.length}`,
      `active enemy ids: ${activeEnemyIds.length > 0 ? activeEnemyIds.join(", ") : "none"}`,
      `defeated enemy ids: ${defeatedEnemyIds.length > 0 ? defeatedEnemyIds.join(", ") : "none"}`,
    ];
    const encounterLines = [
      `battleTransitionTimer: ${gameState.battleTransitionTimer.toFixed(0)}ms`,
      `battleTransitionProgress: ${gameState.battleTransitionProgress.toFixed(2)}`,
      `currentEncounterId: ${gameState.currentEncounterEnemyId ?? "none"}`,
      `currentEncounterLabel: ${gameState.currentEncounterEnemyLabel ?? "none"}`,
      `battlefieldPlayerSide: ${gameState.battlefieldPlayerSide}`,
      `battlefieldEnemySide: ${gameState.battlefieldEnemySide}`,
      `playerBattleFacing: ${gameState.playerBattleFacing}`,
      `enemyBattleFacing: ${gameState.enemyBattleFacing}`,
      `lastBattleResult: ${gameState.lastBattleResult}`,
      `encounterCooldown: ${gameState.encounterCooldown.toFixed(0)}ms`,
      `ignoredEncounterId: ${gameState.ignoredEncounterId ?? "none"}`,
    ];

    ctx.fillStyle = "rgba(9, 13, 25, 0.76)";
    ctx.fillRect(10, 48, 940, 180);
    ctx.strokeStyle = "#6f80b8";
    ctx.strokeRect(10, 48, 940, 180);

    ctx.fillStyle = "#d5cff4";
    ctx.font = "11px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    movementLines.forEach((line, index) => ctx.fillText(line, 18, 64 + index * 16));
    environmentLines.forEach((line, index) => ctx.fillText(line, 330, 64 + index * 16));
    encounterLines.forEach((line, index) => ctx.fillText(line, 638, 64 + index * 16));
  }

  function getPlatformColor(kind) {
    switch (kind) {
      case "root":
        return "#7b5437";
      case "mushroom":
        return "#b85a7c";
      case "boss":
        return "#7d769e";
      default:
        return "#1f6d75";
    }
  }

  function renderPlatform(platform) {
    ctx.fillStyle = getPlatformColor(platform.kind);
    ctx.fillRect(platform.x, platform.y, platform.width, platform.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(platform.x, platform.y, platform.width, 5);

    if (platform.canDropThrough) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.36)";
      for (let x = platform.x + 8; x < platform.x + platform.width - 8; x += 18) {
        ctx.fillRect(x, platform.y + 8, 8, 3);
      }
    }

    if (platform.kind === "mushroom") {
      ctx.fillStyle = "#e0a0b8";
      ctx.fillRect(platform.x + 10, platform.y - 10, platform.width - 20, 10);
    }

    if (platform.kind === "boss") {
      ctx.strokeStyle = "#d4c4ff";
      ctx.strokeRect(platform.x, platform.y - 92, platform.width, 120);
      ctx.fillStyle = "#d4c4ff";
      ctx.font = "16px monospace";
      ctx.textAlign = "center";
      ctx.fillText("BOSS AREA PLACEHOLDER", platform.x + platform.width / 2, platform.y - 48);
    }
  }

  function renderZoneLabel(zone, text, color) {
    ctx.fillStyle = color;
    ctx.font = "12px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(text, zone.x + zone.width / 2, zone.y - 5);
  }

  function renderInteractionZone(zone) {
    switch (zone.type) {
      case "door": {
        const isOpen = isDoorOpen(zone);
        ctx.fillStyle = isOpen ? "rgba(98, 233, 190, 0.13)" : "#704b83";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeStyle = isOpen ? "#62e9be" : "#dcb4ff";
        ctx.setLineDash(isOpen ? [7, 6] : []);
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
        ctx.setLineDash([]);
        renderZoneLabel(zone, isOpen ? "OPEN" : "DOOR", isOpen ? "#62e9be" : "#f1dcff");
        break;
      }
      case "switch":
      case "trigger": {
        const active = gameState.interactions.activeIds.has(zone.id);
        ctx.fillStyle = active ? "#62e9be" : zone.type === "switch" ? "#f0c75b" : "#bb91e3";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeStyle = "#13111c";
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
        renderZoneLabel(zone, zone.type === "switch" ? "SWITCH" : "TRIGGER", "#f4edff");
        break;
      }
      case "vine":
        ctx.strokeStyle = "#58c18b";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(zone.x + zone.width / 2, zone.y);
        ctx.bezierCurveTo(zone.x, zone.y + 70, zone.x + zone.width, zone.y + 150, zone.x + zone.width / 2, zone.y + zone.height);
        ctx.stroke();
        ctx.lineWidth = 1;
        renderZoneLabel(zone, "VINE", "#8af0ba");
        break;
      case "ladder":
        ctx.strokeStyle = "#d0ab63";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(zone.x + 7, zone.y);
        ctx.lineTo(zone.x + 7, zone.y + zone.height);
        ctx.moveTo(zone.x + zone.width - 7, zone.y);
        ctx.lineTo(zone.x + zone.width - 7, zone.y + zone.height);
        ctx.stroke();
        ctx.lineWidth = 2;
        for (let y = zone.y + 12; y < zone.y + zone.height; y += 22) {
          ctx.beginPath();
          ctx.moveTo(zone.x + 7, y);
          ctx.lineTo(zone.x + zone.width - 7, y);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
        renderZoneLabel(zone, "LADDER", "#f1d294");
        break;
      case "climbable-wall":
        ctx.fillStyle = "#584b65";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeStyle = "#c4a9de";
        for (let y = zone.y + 12; y < zone.y + zone.height; y += 20) {
          ctx.beginPath();
          ctx.moveTo(zone.x + 5, y);
          ctx.lineTo(zone.x + zone.width - 5, y - 10);
          ctx.stroke();
        }
        renderZoneLabel(zone, "CLIMB WALL", "#ddc8f5");
        break;
      case "water":
        ctx.fillStyle = "rgba(60, 167, 215, 0.54)";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeStyle = "#75dcff";
        for (let x = zone.x + 6; x < zone.x + zone.width - 4; x += 18) {
          ctx.beginPath();
          ctx.moveTo(x, zone.y + 8);
          ctx.lineTo(x + 8, zone.y + 4);
          ctx.lineTo(x + 14, zone.y + 8);
          ctx.stroke();
        }
        renderZoneLabel(zone, "WATER", "#8be7ff");
        break;
      case "wind":
        ctx.fillStyle = "rgba(171, 228, 255, 0.08)";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeStyle = "#b7ecff";
        ctx.setLineDash([5, 7]);
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
        ctx.setLineDash([]);
        for (let y = zone.y + zone.height - 30; y > zone.y + 22; y -= 42) {
          const centerX = zone.x + zone.width / 2;
          ctx.beginPath();
          ctx.moveTo(centerX, y);
          ctx.lineTo(centerX, y - 18);
          ctx.lineTo(centerX - 7, y - 10);
          ctx.moveTo(centerX, y - 18);
          ctx.lineTo(centerX + 7, y - 10);
          ctx.stroke();
        }
        renderZoneLabel(zone, "WIND", "#caefff");
        break;
      case "hazard":
        ctx.fillStyle = "rgba(219, 78, 90, 0.34)";
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.fillStyle = "#dd5962";
        for (let x = zone.x; x < zone.x + zone.width; x += 18) {
          ctx.beginPath();
          ctx.moveTo(x, zone.y + 22);
          ctx.lineTo(x + 9, zone.y);
          ctx.lineTo(x + 18, zone.y + 22);
          ctx.fill();
        }
        renderZoneLabel(zone, "RESET HAZARD", "#ff939b");
        break;
      default:
        break;
    }
  }

  function renderEnemyPlaceholder(enemy) {
    if (!enemy.active || enemy.defeated) return;

    switch (enemy.movementArchetype) {
      case "bounded_ground_roam":
        ctx.fillStyle = "#9a7880";
        ctx.fillRect(enemy.x, enemy.y + 8, enemy.width, enemy.height - 8);
        ctx.fillRect(enemy.x + enemy.width - 9, enemy.y, 8, 10);
        ctx.fillStyle = "#ef8994";
        ctx.fillRect(enemy.x + (enemy.moveDirection > 0 ? enemy.width - 12 : 4), enemy.y + 17, 6, 6);
        renderZoneLabel(enemy, "ENEMY: ROOT", "#ffc5cc");
        break;
      case "bounded_flight_hover":
        ctx.fillStyle = "#afa1c8";
        ctx.fillRect(enemy.x + 15, enemy.y + 8, enemy.width - 30, enemy.height - 10);
        ctx.fillStyle = "rgba(190, 179, 216, 0.7)";
        ctx.fillRect(enemy.x, enemy.y + 4, 14, 18);
        ctx.fillRect(enemy.x + enemy.width - 14, enemy.y + 4, 14, 18);
        renderZoneLabel(enemy, "ENEMY: AIR", "#eadfff");
        break;
      case "stationary_mimic":
        ctx.strokeStyle = "#d57d9c";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(enemy.x + enemy.width / 2, enemy.y);
        ctx.bezierCurveTo(
          enemy.x + enemy.width,
          enemy.y + 48,
          enemy.x,
          enemy.y + 92,
          enemy.x + enemy.width / 2,
          enemy.y + enemy.height,
        );
        ctx.stroke();
        ctx.lineWidth = 1;
        renderZoneLabel(enemy, "ENEMY: MIMIC", "#ffd1df");
        break;
      default:
        break;
    }
  }

  function getPlayerRenderBox() {
    const { player } = gameState;

    if (player.isCrawling) {
      return {
        x: player.x - 8,
        y: player.y + player.height - 34,
        width: player.width + 16,
        height: 34,
      };
    }

    if (player.isCrouching) {
      return {
        x: player.x,
        y: player.y + player.height - 48,
        width: player.width,
        height: 48,
      };
    }

    return {
      x: player.x,
      y: player.y,
      width: player.width,
      height: player.height,
    };
  }

  function renderWorld() {
    const { width, height } = gameState.canvas;
    const { world, camera, player, platforms, interactionZones: zones } = gameState;

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#24385e");
    gradient.addColorStop(1, "#0f162b");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    ctx.fillStyle = "#16243f";
    for (let x = 0; x < world.width; x += 120) {
      ctx.fillRect(x, 58, 70, 5);
    }

    ctx.fillStyle = "rgba(84, 130, 103, 0.18)";
    ctx.fillRect(world.bossArea.x, world.bossArea.y, world.bossArea.width, world.bossArea.height);
    ctx.strokeStyle = "rgba(214, 198, 255, 0.72)";
    ctx.strokeRect(world.bossArea.x, world.bossArea.y, world.bossArea.width, world.bossArea.height);

    for (const platform of platforms) {
      renderPlatform(platform);
    }

    for (const zone of zones) {
      renderInteractionZone(zone);
    }

    for (const enemy of gameState.enemies) {
      renderEnemyPlaceholder(enemy);
    }

    const playerRenderBox = getPlayerRenderBox();
    ctx.fillStyle = "#75e9be";
    ctx.fillRect(playerRenderBox.x, playerRenderBox.y, playerRenderBox.width, playerRenderBox.height);

    const facingMarkerWidth = 10;
    const markerX = player.facing === "right"
      ? playerRenderBox.x + playerRenderBox.width - facingMarkerWidth
      : playerRenderBox.x;
    ctx.fillStyle = "#18252a";
    ctx.fillRect(markerX, playerRenderBox.y + Math.min(20, playerRenderBox.height - 14), facingMarkerWidth, 10);

    ctx.restore();
  }

  function renderTitle() {
    const { width } = gameState.canvas;
    ctx.fillStyle = "#ece7ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = "bold 26px 'Trebuchet MS', Verdana, sans-serif";
    ctx.fillText("Fernlyte - Phase 05 Enemy Contact and Battle Transition", width / 2, 12);
  }

  function renderInteractionPrompt() {
    const { prompt } = gameState.interactions;
    if (!prompt) return;

    const { width, height } = gameState.canvas;
    ctx.fillStyle = "rgba(9, 13, 25, 0.9)";
    ctx.fillRect(width / 2 - 145, height - 54, 290, 34);
    ctx.strokeStyle = "#f0c75b";
    ctx.strokeRect(width / 2 - 145, height - 54, 290, 34);
    ctx.fillStyle = "#fff1c4";
    ctx.font = "16px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(prompt, width / 2, height - 37);
  }

  function renderBattleTransitionOverlay() {
    const { width, height } = gameState.canvas;
    const progress = gameState.battleTransitionProgress;
    const scale = 0.58 + progress * 0.42;
    const panelWidth = 680 * scale;
    const panelHeight = 230 * scale;

    ctx.fillStyle = `rgba(7, 9, 18, ${0.18 + progress * 0.58})`;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(25, 29, 46, 0.92)";
    ctx.fillRect((width - panelWidth) / 2, (height - panelHeight) / 2, panelWidth, panelHeight);
    ctx.strokeStyle = "#d7bfef";
    ctx.lineWidth = 3;
    ctx.strokeRect((width - panelWidth) / 2, (height - panelHeight) / 2, panelWidth, panelHeight);
    ctx.lineWidth = 1;

    ctx.fillStyle = "#f3ebff";
    ctx.font = "bold 26px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CONTACT ENCOUNTER", width / 2, height / 2 - 26);
    ctx.font = "16px monospace";
    ctx.fillText(gameState.currentEncounterEnemyLabel ?? "Unknown enemy", width / 2, height / 2 + 16);
  }

  function renderBattleActor(label, x, y, width, height, color, facing) {
    ctx.fillStyle = color;
    ctx.fillRect(x - width / 2, y - height, width, height);
    ctx.fillStyle = "#161624";
    const markerX = facing === "right" ? x + width / 2 - 12 : x - width / 2 + 4;
    ctx.fillRect(markerX, y - height + 22, 8, 10);

    ctx.fillStyle = "#eee9ff";
    ctx.font = "14px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(label, x, y + 8);
    ctx.fillText(`faces ${facing} ${facing === "right" ? ">" : "<"}`, x, y + 28);
  }

  function renderBattlefieldOverlay() {
    const { width, height } = gameState.canvas;
    const fernX = gameState.battlefieldPlayerSide === "left" ? 262 : 698;
    const enemyX = gameState.battlefieldEnemySide === "left" ? 262 : 698;
    const floorY = 417;

    ctx.fillStyle = "rgba(6, 9, 17, 0.88)";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#25263a";
    ctx.fillRect(74, 78, width - 148, 394);
    ctx.strokeStyle = "#b9adcc";
    ctx.strokeRect(74, 78, width - 148, 394);

    ctx.fillStyle = "#f3ebff";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("Phase 05 - Battle Transition Prototype", width / 2, 94);
    ctx.font = "15px monospace";
    ctx.fillText(
      `${gameState.currentEncounterEnemyLabel} [${gameState.currentEncounterEnemyId}]`,
      width / 2,
      126,
    );

    ctx.fillStyle = "#515568";
    ctx.fillRect(150, floorY, width - 300, 8);
    renderBattleActor(
      `Fern (${gameState.battlefieldPlayerSide})`,
      fernX,
      floorY,
      58,
      92,
      "#75e9be",
      gameState.playerBattleFacing,
    );
    // Future Champions/party formation extends Fern's player-side formation here.
    renderBattleActor(
      `Enemy (${gameState.battlefieldEnemySide})`,
      enemyX,
      floorY,
      68,
      78,
      "#c590a7",
      gameState.enemyBattleFacing,
    );

    ctx.fillStyle = "#eee9ff";
    ctx.font = "16px monospace";
    ctx.fillText("V: prototype victory    R / Escape: prototype run", width / 2, 444);
    ctx.font = "bold 14px monospace";
    ctx.fillText("Phase 05 - Battle Transition Prototype", width / 2, 472);
    ctx.font = "12px monospace";
    ctx.fillText(
      `${gameState.currentEncounterEnemyLabel} [${gameState.currentEncounterEnemyId}]`,
      width / 2,
      492,
    );
  }

  function render() {
    renderWorld();
    renderTitle();

    if (gameState.gameMode === GAME_MODES.exploration) {
      renderInteractionPrompt();
    } else if (gameState.gameMode === GAME_MODES.battleTransition) {
      renderBattleTransitionOverlay();
    } else if (gameState.gameMode === GAME_MODES.battle) {
      renderBattlefieldOverlay();
    }

    if (gameState.debug) {
      renderInputDebug();
    }
  }

  function loop(timestamp) {
    if (!gameState.isRunning) return;

    const rawDelta = timestamp - gameState.lastTimestamp;
    const deltaMs = Math.min(100, Math.max(0, rawDelta));
    gameState.lastTimestamp = timestamp;

    update(deltaMs);
    render();

    requestAnimationFrame(loop);
  }

  init();
})();
