import { z } from "zod";
import { isPlayerBoardPath } from "./paddle-stack";

export const playerHomePath = "/my-bookings";
export const playerBookingsPath = "/my-bookings/all";
export const playerProfilePath = "/profile";
export const playerAccountPath = "/account";
export const playerOpenPlayPath = "/open-play";
export const playerOpenPlayBookingPath = "/book?play=open";
export const playerLeaderboardPath = "/open-play?view=leaderboard";
export const playerNameMaxLength = 100;

export function isMembershipPath(path: string) {
  return path === "/membership" || path === "/membership/apply";
}

export function isPolicyPath(path: string) {
  return path === "/privacy" || path === "/terms";
}

export function isPlayerPath(path: string) {
  return [playerHomePath, playerBookingsPath, playerProfilePath, playerAccountPath, playerOpenPlayPath, "/book", "/court-rules", "/resort"].includes(path)
    || isPolicyPath(path) || isMembershipPath(path) || path.startsWith("/booking/") || path === "/resort/reservations" || path.startsWith("/resort/reservations/") || isPlayerBoardPath(path);
}

export const playerSkills = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

export const playerHands = { left: "Left-handed", right: "Right-handed" } as const;

export const playerPhotoSettings = {
  avatar: { label: "profile photo", width: 256, height: 256, maxUploadBytes: 400_000, maxDataLength: 98_304 },
  cover: { label: "cover photo", width: 1500, height: 700, maxUploadBytes: 500_000, maxDataLength: 262_144, background: "#eaeaea" },
} as const;

const webpPhoto = /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/;

export const playerProfileSchema = z.object({
  nickname: z.string().trim().max(playerNameMaxLength),
  bio: z.string().trim().max(120),
  skill_level: z.enum(["beginner", "intermediate", "advanced"]).nullable(),
  playing_hand: z.enum(["left", "right"]).nullable(),
  avatar_data: z.string().max(playerPhotoSettings.avatar.maxDataLength).regex(webpPhoto).nullable(),
  cover_data: z.string().max(playerPhotoSettings.cover.maxDataLength).regex(webpPhoto).nullable().default(null),
});

export type PlayerProfile = z.infer<typeof playerProfileSchema>;

export const playerMatchRecordSchema = z.object({
  played: z.int().nonnegative(),
  wins: z.int().nonnegative(),
  losses: z.int().nonnegative(),
});

export const playerResultProfileSchema = playerProfileSchema.extend({
  session_date: z.iso.date().optional(),
  session_record: playerMatchRecordSchema.extend({
    draws: z.int().nonnegative(),
    rank: z.int().positive().nullable(),
    points_for: z.int().nonnegative(),
    points_against: z.int().nonnegative(),
  }).optional(),
  can_record_visit: z.boolean().optional(),
});

export type PlayerMatchRecordStats = z.infer<typeof playerMatchRecordSchema>;
export type PlayerResultProfile = z.infer<typeof playerResultProfileSchema>;

export const emptyPlayerProfile: PlayerProfile = {
  nickname: "", bio: "", skill_level: null, playing_hand: null, avatar_data: null, cover_data: null,
};
