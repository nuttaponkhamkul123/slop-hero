import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import zlib from 'zlib';
import { Server, Socket } from 'socket.io';
import GameServer from './gameServer';
import accountManager from './accountManager';
import * as adminCommands from './adminCommands';
import * as DF from './dungeonFeatures';
import * as WINGS from './wingSkins';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  // Compress large frames (init_game, zone_change, big ticks) while skipping tiny packets
  perMessageDeflate: {
    threshold: 1024
  }
});

process.on('uncaughtException', (err: Error) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});
process.on('unhandledRejection', (reason: any) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

const PORT = process.env.PORT || 3000;

// Resolve root directory correctly in both tsx dev and dist/ production
const rootDir = fs.existsSync(path.resolve(process.cwd(), 'public'))
  ? process.cwd()
  : path.resolve(__dirname, '..');
const publicDir = path.resolve(rootDir, 'public');

// Serve static frontend files with gzip compression for text assets and smart cache headers
const COMPRESSIBLE_MIME: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const STATIC_ASSET_RE = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|wav|mp3|ogg)$/i;
const gzipCache = new Map<string, { mtimeMs: number; size: number; etag: string; buf: Buffer }>();

app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method !== 'GET') return next();
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (!acceptEnc.includes('gzip')) return next();
  const reqPath = req.path === '/' ? '/index.html' : req.path;
  const ext = path.extname(reqPath).toLowerCase();
  const contentType = COMPRESSIBLE_MIME[ext];
  if (!contentType) return next();
  const filePath = path.resolve(publicDir, '.' + reqPath);
  if (!filePath.startsWith(publicDir + path.sep) && filePath !== publicDir) return next();
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile() || st.size < 1024) return next();
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}-gz"`;
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    const cached = gzipCache.get(filePath);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', cached.buf.length);
      res.end(cached.buf);
      return;
    }
    fs.readFile(filePath, (readErr, raw) => {
      if (readErr) return next();
      zlib.gzip(raw, { level: zlib.constants.Z_BEST_SPEED }, (zErr, compressed) => {
        if (zErr) return next();
        gzipCache.set(filePath, { mtimeMs: st.mtimeMs, size: st.size, etag, buf: compressed });
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', compressed.length);
        res.end(compressed);
      });
    });
  });
});

app.use(express.static(publicDir, {
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    if (STATIC_ASSET_RE.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    }
  }
}));

// Fingerprint of the client files at startup: after a restart, a client that
// reconnects to a different version reloads to pick up the new files
function clientVersion(dir: string): string {
  const hash = crypto.createHash('sha1');
  const walk = (d: string) => {
    for (const name of fs.readdirSync(d).sort()) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else hash.update(`${path.relative(dir, p)}:${st.size}:${st.mtimeMs}\n`);
    }
  };
  try { walk(dir); } catch (_) {}
  return hash.digest('hex').slice(0, 12);
}
const CLIENT_VERSION = clientVersion(publicDir);

const sendAudio = (res: Response, filename: string) => {
  const filePath = path.resolve(rootDir, filename);
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath, { maxAge: '7d' });
  } else {
    res.status(404).send('Not Found');
  }
};

// Explicit route to serve city.wav music file
app.get('/city.wav', (_req: Request, res: Response) => sendAudio(res, 'city.wav'));

// Explicit route to serve dunjion.wav music file for dungeon zone
app.get(['/dunjion.wav', '/dungeon.wav', '/dunjion'], (_req: Request, res: Response) => sendAudio(res, 'dunjion.wav'));

// Explicit route to serve login.wav music file for the login screen
app.get('/login.wav', (_req: Request, res: Response) => sendAudio(res, 'login.wav'));

// Explicit route to serve frosfell.wav music file for the Frostfell zone
app.get(['/frosfell.wav', '/frostfell.wav'], (_req: Request, res: Response) => sendAudio(res, 'frosfell.wav'));

// Explicit route to serve "shadowfell ruins.wav" music file for the Shadowfell zone
app.get('/shadowfell-ruins.wav', (_req: Request, res: Response) => sendAudio(res, 'shadowfell ruins.wav'));

// Explicit route to serve wildwood.wav music file for the Verdant Wildwood zone
app.get('/wildwood.wav', (_req: Request, res: Response) => sendAudio(res, 'wildwood.wav'));

// Explicit route to serve celestial.wav music file for the Celestial Reach zone
app.get('/celestial.wav', (_req: Request, res: Response) => sendAudio(res, 'celestial.wav'));

// Initialize Game Engine
const gameServer = new GameServer(io);

// Handle WebSockets
io.on('connection', (socket: Socket) => {
  console.log(`[Socket Connected] ID: ${socket.id}`);
  socket.emit('server_version', CLIENT_VERSION);

  // Every handler runs in the context of the sender's dungeon instance, so
  // zone-wide emits and lookups from inside a dungeon stay in that instance.
  const rawOn = socket.on.bind(socket);
  socket.on = (event: string, handler: (...args: any[]) => void): Socket =>
    rawOn(event, (...args: any[]) => (gameServer as any).runAs(socket.id, () => handler(...args)));

  socket.on('account_register', (data: any) => {
    gameServer.handleAccountRegister(socket, data);
  });

  socket.on('account_login', (data: any) => {
    gameServer.handleAccountLogin(socket, data);
  });

  socket.on('create_character', (data: any) => {
    gameServer.handleCreateCharacter(socket, data);
  });

  socket.on('delete_character', (data: any) => {
    gameServer.handleDeleteCharacter(socket, data);
  });

  socket.on('join_game', (data: any) => {
    gameServer.addPlayer(socket, data);
  });

  socket.on('use_revival_stone', (data: any) => {
    gameServer.handleUseRevivalStone(socket.id, !!(data && data.super));
  });

  // Death screen: give up the respawn wait and return to town now
  socket.on('respawn_town', () => {
    gameServer.handleRespawnTown(socket.id);
  });

  // Ping wheel: help / on my way / danger / thanks
  socket.on('party_ping', (data: any) => {
    gameServer.handlePartyPing(socket.id, data);
  });

  socket.on('server_stats_request', () => {
    socket.emit('server_stats', gameServer.serverStats());
  });

  socket.on('player_input', (input: any) => {
    gameServer.handlePlayerInput(socket.id, input);
  });

  socket.on('set_effects', (data: any) => {
    gameServer.handleSetEffects(socket.id, data);
  });

  socket.on('player_attack', (targetInfo: any) => {
    gameServer.handlePlayerAttack(socket.id, targetInfo);
  });

  socket.on('player_skill', (skillData: any) => {
    gameServer.handlePlayerSkill(socket.id, skillData);
  });

  socket.on('use_potion', (potionType: any) => {
    gameServer.handleUsePotion(socket.id, potionType);
  });

  socket.on('use_portal', () => {
    gameServer.handleUsePortal(socket.id);
  });

  socket.on('use_field_feature', (data: any) => {
    gameServer.handleUseFieldFeature(socket.id, data && data.id);
  });

  socket.on('spawn_boss_portal', () => {
    gameServer.handleSpawnBossPortal(socket.id);
  });

  socket.on('pickup_item', (itemId: any) => {
    gameServer.handlePickupItem(socket.id, itemId);
  });

  socket.on('send_chat', (message: any) => {
    gameServer.handleChatMessage(socket.id, message);
  });

  // Admin menu dropdown data (answers { isAdmin: false } to everyone else)
  socket.on('admin_catalog', () => {
    socket.emit('admin_catalog', adminCommands.buildCatalog(gameServer, (gameServer as any).players.get(socket.id)));
  });

  socket.on('buy_item', (data: any) => {
    gameServer.handleBuyItem(socket.id, data.itemId, data.count || data.quantity || 1);
  });

  socket.on('sell_item', (data: any) => {
    gameServer.handleSellItem(socket.id, data.itemIndex, data.quantity);
  });

  socket.on('toggle_favorite', (data: any) => {
    gameServer.handleToggleFavorite(socket.id, data);
  });

  socket.on('sell_items', (data: any) => {
    gameServer.handleSellItems(socket.id, data && data.entries);
  });

  socket.on('equip_item', (data: any) => {
    gameServer.handleEquipItem(socket.id, data.itemIndex);
  });

  socket.on('unequip_item', (data: any) => {
    gameServer.handleUnequipItem(socket.id, data.slot);
  });

  socket.on('sp_transform', () => {
    gameServer.handleSpTransform(socket.id);
  });

  socket.on('sp_card_enhance', (data: any) => {
    gameServer.handleSpCardEnhance(socket.id, data);
  });

  socket.on('sp_card_exchange', (data: any) => {
    gameServer.handleSpCardExchange(socket.id, data);
  });

  socket.on('enhance_item', (data: any) => {
    gameServer.handleEnhanceItem(socket.id, data);
  });

  socket.on('salvage_item', (data: any) => {
    gameServer.handleSalvageItem(socket.id, data);
  });

  socket.on('reforge_item', (data: any) => {
    gameServer.handleReforgeItem(socket.id, data);
  });
  socket.on('item_attributes', (data: any) => {
    gameServer.handleAttributes(socket.id, data);
  });

  socket.on('socket_rune', (data: any) => {
    gameServer.handleSocketRune(socket.id, data);
  });
  socket.on('craft', (data: any) => {
    gameServer.handleCraft(socket.id, data);
  });

  socket.on('unsocket_rune', (data: any) => {
    gameServer.handleUnsocketRune(socket.id, data);
  });

  socket.on('expand_socket', (data: any) => {
    gameServer.handleExpandSocket(socket.id, data);
  });

  socket.on('use_bag_expander', (data: any) => {
    gameServer.handleUseBagExpander(socket.id, data);
  });

  socket.on('open_personal_chest', () => {
    gameServer.handleOpenPersonalChest(socket.id);
  });

  socket.on('deposit_to_chest', (data: any) => {
    gameServer.handleDepositToChest(socket.id, data);
  });

  socket.on('withdraw_from_chest', (data: any) => {
    gameServer.handleWithdrawFromChest(socket.id, data);
  });

  socket.on('use_chest_expander', (data: any) => {
    gameServer.handleUseChestExpander(socket.id, data);
  });

  socket.on('use_town_scroll', (data: any) => {
    gameServer.handleUseTownScroll(socket.id, data);
  });

  socket.on('open_chest', (data: any) => {
    gameServer.handleOpenChest(socket.id, data.chestId);
  });

  // Dungeon boons, the cursed shrine and the weekly leaderboard (dungeonFeatures.ts)
  socket.on('dungeon_pick_boon', (data: any) => DF.handlePickBoon(gameServer, socket.id, data));
  socket.on('dungeon_shrine_accept', (data: any) => DF.handleShrine(gameServer, socket.id, data));
  socket.on('dungeon_weekly_get', (data: any) => {
    const floor = Math.max(1, Math.min(10, parseInt(data && data.floor, 10) || 1));
    const difficulty = ['normal', 'hard', 'nightmare'].includes(data && data.difficulty) ? data.difficulty : 'normal';
    const week = DF.weekId();
    socket.emit('dungeon_weekly', { week, floor, difficulty, entries: DF.weeklyEntries(week, floor, difficulty) });
  });

  // SP wing wardrobe (wingSkins.ts)
  socket.on('set_wing_style', (data: any) => WINGS.handleSetWingStyle(gameServer, socket.id, data));
  socket.on('use_wing_skin', (data: any) => WINGS.handleUseWingSkin(gameServer, socket.id, data));

  socket.on('open_town_portal', () => {
    gameServer.handleOpenTownPortal(socket.id);
  });

  socket.on('use_player_portal', () => {
    gameServer.handleUsePlayerPortal(socket.id);
  });

  socket.on('open_field_waypoints', () => {
    gameServer.handleOpenFieldWaypoints(socket.id);
  });

  socket.on('teleport_field_zone', (data: any) => {
    gameServer.handleTeleportFieldZone(socket.id, data && data.zoneId);
  });

  socket.on('enter_dungeon', (options: any) => {
    gameServer.handleEnterDungeon(socket.id, options);
  });

  socket.on('leave_dungeon', () => {
    gameServer.handleLeaveDungeon(socket.id);
  });

  // Eternal Rift (wave defence) and James the Gatekeeper
  socket.on('enter_rift', (options: any) => {
    gameServer.handleEnterRift(socket.id, options || {});
  });

  socket.on('rift_build', (data: any) => {
    gameServer.handleRiftBuild(socket.id, data);
  });

  socket.on('rift_choice', (data: any) => {
    gameServer.handleRiftChoice(socket.id, data);
  });

  socket.on('james_forge', (data: any) => {
    gameServer.handleJamesForge(socket.id, data);
  });

  socket.on('allocate_skill_point', (data: any) => {
    gameServer.handleAllocateSkillPoint(socket.id, data ? data.skillId : null);
  });

  socket.on('allocate_passive_path', (data: any) => {
    gameServer.handleAllocatePassives(socket.id, data && Array.isArray(data.ids) ? data.ids : []);
  });

  socket.on('refund_passive', (data: any) => {
    gameServer.handleRefundPassive(socket.id, data ? data.id : null);
  });

  socket.on('reset_skill_points', () => {
    gameServer.handleResetSkillPoints(socket.id);
  });

  socket.on('customize_skill_slot', (data: any) => {
    gameServer.handleCustomizeSkill(socket.id, data);
  });

  socket.on('socket_support_gem', (data: any) => {
    gameServer.handleSocketSupportGem(socket.id, data);
  });

  socket.on('unsocket_support_gem', (data: any) => {
    gameServer.handleUnsocketSupportGem(socket.id, data);
  });

  socket.on('unlock_skill_socket', (data: any) => {
    gameServer.handleUnlockSkillSocket(socket.id, data);
  });

  // Party System Socket Handlers
  socket.on('party_invite', (data: any) => {
    gameServer.handlePartyInvite(socket.id, data);
  });

  socket.on('party_accept', (data: any) => {
    gameServer.handlePartyAccept(socket.id, data);
  });

  socket.on('party_decline', (data: any) => {
    gameServer.handlePartyDecline(socket.id, data);
  });

  socket.on('party_leave', () => {
    gameServer.handlePartyLeave(socket.id);
  });

  socket.on('party_kick', (data: any) => {
    gameServer.handlePartyKick(socket.id, data);
  });

  socket.on('party_summon', () => {
    gameServer.handlePartySummon(socket.id);
  });

  socket.on('party_summon_accept', (data: any) => {
    gameServer.handlePartySummonAccept(socket.id, data);
  });

  socket.on('party_list_candidates', () => {
    gameServer.handlePartyListCandidates(socket.id);
  });

  socket.on('set_potion_slot', (data: any) => {
    gameServer.handleSetPotionSlot(socket.id, data);
  });

  socket.on('set_loot_filter', (data: any) => {
    gameServer.handleSetLootFilter(socket.id, data);
  });

  socket.on('disconnect', () => {
    console.log(`[Socket Disconnected] ID: ${socket.id}`);
    gameServer.removePlayer(socket.id);
  });
});

// Graceful restart (Ctrl+C, pm2 restart, docker stop): warn the clients, save
// every online hero, then exit. Clients show "Updating..." and rejoin by themselves.
let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Shutdown] ${signal}: saving ${gameServer.players.size} online players...`);
  io.emit('server_restarting');
  try {
    gameServer.saveAllOnlinePlayers();
    accountManager.saveAccountsSync(); // blocking on purpose: must finish before exit
    accountManager.saveSessionsSync();
  } catch (err) {
    console.error('[Shutdown] Save failed:', err);
  }
  // give the warning a moment to reach the clients
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`⚔️  SLOP HERO MMORPG SERVER RUNNING ON:        ⚔️`);
  console.log(`👉  http://localhost:${PORT}                   👈`);
  console.log(`===============================================`);
});

export { app, server, io, gameServer };

