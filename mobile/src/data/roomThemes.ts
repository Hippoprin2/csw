// 자동 생성: scripts/gen_room_themes.py → 수정하지 말고 다시 생성
// 방 바꾸기 (MONETIZATION 5-3장). 테마 방 = 처음 방과 같은 자리·크기, 다른 그림. 병·단짝 자리는 ROOM 것을 그대로 씀
import { ROOM } from './world';

export type RoomArt = typeof ROOM;
export const ROOMS = [
  { id: 'basic', name: '처음 방', card: require('@/assets/room_themes/cards/basic.webp') },
  { id: 'sea', name: '바닷가 방', card: require('@/assets/room_themes/cards/sea.webp') },
] as const;
export type RoomId = (typeof ROOMS)[number]['id'];

const ART_OF: Record<RoomId, RoomArt> = {
  basic: ROOM,
  sea: {
    ...ROOM,
    background: require('@/assets/room_themes/sea/background.webp'),
    items: [
      { id: 'curtain', slot: 'window', z: 0, x: 971, y: 267, w: 490, h: 386, source: require('@/assets/room_themes/sea/curtain.webp') },
      { id: 'frame', slot: 'wall_left', z: 1, x: 671, y: 302, w: 292, h: 165, source: require('@/assets/room_themes/sea/frame.webp') },
      { id: 'wall_clock', slot: 'wall_right', z: 2, x: 1452, y: 383, w: 114, h: 131, source: require('@/assets/room_themes/sea/wall_clock.webp') },
      { id: 'garland', slot: 'wall_top', z: 3, x: 626, y: 96, w: 849, h: 165, source: require('@/assets/room_themes/sea/garland.webp') },
      { id: 'string_lights', slot: 'wall_top', z: 4, x: 627, y: 97, w: 847, h: 147, source: require('@/assets/room_themes/sea/string_lights.webp') },
      { id: 'mobile', slot: 'ceiling', z: 5, x: 809, y: 0, w: 244, h: 535, source: require('@/assets/room_themes/sea/mobile.webp') },
      { id: 'bookshelf', slot: 'back_right', z: 6, x: 1260, y: 565, w: 369, h: 441, source: require('@/assets/room_themes/sea/bookshelf.webp') },
      { id: 'bed', slot: 'back_left', z: 7, x: 559, y: 717, w: 631, h: 297, source: require('@/assets/room_themes/sea/bed.webp') },
      { id: 'radio_stand', slot: 'bedside', z: 8, x: 494, y: 715, w: 208, h: 249, source: require('@/assets/room_themes/sea/radio_stand.webp') },
      { id: 'aquarium', slot: 'bedside', z: 9, x: 473, y: 742, w: 229, h: 222, source: require('@/assets/room_themes/sea/aquarium.webp') },
      { id: 'easel', slot: 'lean', z: 10, x: 1228, y: 694, w: 163, h: 297, source: require('@/assets/room_themes/sea/easel.webp') },
      { id: 'guitar', slot: 'lean', z: 11, x: 1272, y: 558, w: 94, h: 320, source: require('@/assets/room_themes/sea/guitar.webp') },
      { id: 'harvest_tulip', slot: 'sill_vase', z: 12, x: 1158, y: 460, w: 81, h: 200, source: require('@/assets/room_themes/sea/harvest_tulip.webp') },
      { id: 'harvest_sunflower', slot: 'sill_vase', z: 13, x: 1154, y: 465, w: 83, h: 195, source: require('@/assets/room_themes/sea/harvest_sunflower.webp') },
      { id: 'harvest_strawberry', slot: 'sill_plate', z: 14, x: 1221, y: 559, w: 81, h: 119, source: require('@/assets/room_themes/sea/harvest_strawberry.webp') },
      { id: 'harvest_sweet_potato', slot: 'sill_basket', z: 15, x: 1223, y: 466, w: 166, h: 216, source: require('@/assets/room_themes/sea/harvest_sweet_potato.webp') },
      { id: 'rug', slot: 'floor_center', z: 16, x: 742, y: 971, w: 660, h: 72, source: require('@/assets/room_themes/sea/rug.webp') },
      { id: 'low_table', slot: 'floor_right', z: 17, x: 1213, y: 878, w: 248, h: 161, source: require('@/assets/room_themes/sea/low_table.webp') },
      { id: 'lamp', slot: 'front_left', z: 19, x: 531, y: 619, w: 243, h: 410, source: require('@/assets/room_themes/sea/lamp.webp') },
      { id: 'squirrel', slot: 'front_center', z: 20, x: 757, y: 832, w: 175, h: 213, source: require('@/assets/room_themes/sea/squirrel.webp') },
      { id: 'cushion', slot: 'front_center', z: 21, x: 746, y: 968, w: 183, h: 76, source: require('@/assets/room_themes/sea/cushion.webp') },
      { id: 'big_plant', slot: 'front_right', z: 22, x: 1326, y: 802, w: 227, h: 278, source: require('@/assets/room_themes/sea/big_plant.webp') },
    ],
    jarCabinet: { ...ROOM.jarCabinet, glass: { source: require('@/assets/room_themes/sea/cabinet_glass.webp'), x: 1753, y: 405, w: 273, h: 444 } },
  },
};

// 모르는 방(앱보다 서버가 새것)이면 처음 방으로
export const roomOf = (id?: string | null): RoomId => ROOMS.find((r) => r.id === id)?.id ?? 'basic';
export const roomArt = (id: RoomId): RoomArt => ART_OF[id];
