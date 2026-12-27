import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, CalendarDays, Trophy } from "lucide-react";
import { TIME_ZONE } from "@/lib/booking";
import { membershipApplyPath, type membershipStatus } from "@/lib/membership-applications";
import { playerAccountPath, playerHands, playerPhotoSettings, playerProfilePath, playerSkills, type PlayerProfile } from "@/lib/player";
import styles from "./player.module.css";
import profileStyles from "./player-profile.module.css";

const joinedDate = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: TIME_ZONE });
const { width: coverWidth, height: coverHeight, background: coverBackground } = playerPhotoSettings.cover;

type MembershipState = ReturnType<typeof membershipStatus>;
const membershipLabels = {
  Expired: "Membership expired",
  "Awaiting payment": "Continue membership payment",
  "Pending verification": "Membership under review",
  "Payment rejected": "Membership payment rejected",
} satisfies Record<Exclude<MembershipState, "Active" | "Refunded">, string>;

export function PlayerIdentity({ name, email, joined, profile, membership, showMembership = true, avatarControl, hasChampionships,
  compact = false, heading: Heading = "h1", greeting }: {
  greeting?: string;
  name?: unknown;
  email?: string;
  joined?: string;
  profile: PlayerProfile;
  membership?: MembershipState | null;
  showMembership?: boolean;
  avatarControl?: ReactNode;
  hasChampionships?: boolean;
  compact?: boolean;
  heading?: "h1" | "h2";
}) {
  const accountName = typeof name === "string" ? name.trim() : "";
  const displayName = profile.nickname.trim() || accountName || "Player";
  const initials = displayName.split(/\s+/).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
  const joinedAt = joined ? new Date(joined) : null;
  const isMember = membership === "Active";
  const canJoin = membership === null || membership === "Refunded";
  const membershipDetailsHref = `${playerAccountPath}#account-membership-heading`;
  const membershipHref = membership === "Awaiting payment" ? membershipApplyPath
    : canJoin ? "/membership"
    : membership === undefined ? playerAccountPath : membershipDetailsHref;
  const membershipLabel = !showMembership || isMember ? null : canJoin ? "Get membership"
    : membership ? membershipLabels[membership] : "Membership status unavailable";

  if (greeting) return (
    <header className={styles.welcome}>
      <img className={styles.welcomePhoto} src={profile.cover_data || "/images/casa-poolside.webp"} alt="" fetchPriority="high" />
      <Link href={playerProfilePath} className={styles.welcomeAvatar} aria-label={`View profile for ${displayName}`}>
        {profile.avatar_data ? <img src={profile.avatar_data} alt="" width={76} height={76} /> : initials}
      </Link>
      <h1>{greeting}, <em>{profile.nickname.trim() || displayName.split(/\s+/)[0]}</em></h1>
      <div className={styles.welcomeMeta}>
        {showMembership && <Link href={membershipHref}>
          <BadgeCheck size={17} aria-hidden="true" />
          {isMember ? "Active member" : membershipLabel}
        </Link>}
        {joinedAt && !Number.isNaN(joinedAt.getTime()) && (
          <time dateTime={joined}>Joined {joinedDate.format(joinedAt)}</time>
        )}
      </div>
    </header>
  );

  if (!compact) return (
    <div className={profileStyles.identity}>
      <div className={profileStyles.avatar}>
        {profile.avatar_data ? <img src={profile.avatar_data} alt="" width={96} height={96} /> : <span aria-hidden="true">{initials}</span>}
        {avatarControl}
      </div>
      <div className={profileStyles.name}>
        <Heading>{displayName}</Heading>
        {email && <p>{email}</p>}
        {joinedAt && !Number.isNaN(joinedAt.getTime()) && (
          <time dateTime={joined}><CalendarDays size={15} aria-hidden="true" /> Joined {joinedDate.format(joinedAt)}</time>
        )}
      </div>
      {(showMembership || hasChampionships) && <div className={profileStyles.badges}>
        {showMembership && <Link href={membershipHref}>
          <BadgeCheck size={17} aria-hidden="true" /> {isMember ? "Active member" : membershipLabel}
        </Link>}
        {hasChampionships && <a href="#player-achievements">
          <Trophy size={16} aria-hidden="true" /> Session champion
        </a>}
      </div>}
    </div>
  );

  return (
    <div className={styles.identity} data-compact={compact || undefined}>
      <div className={styles.cover} style={{ aspectRatio: `${coverWidth} / ${coverHeight}`, backgroundColor: coverBackground }}>
        {profile.cover_data && <img className={styles.coverPhoto} src={profile.cover_data} alt=""
          width={coverWidth} height={coverHeight} />}
      </div>
      <div className={styles.identityActions}>
        <div className={styles.avatarFrame}>
          <span className={styles.avatar} aria-hidden="true">
            {profile.avatar_data ? <img src={profile.avatar_data} alt="" width={78} height={78} /> : initials}
          </span>
        </div>
      </div>
      <div className={styles.name}>
        <div className={styles.nameLine}>
          <Heading>{displayName}</Heading>
          {showMembership && isMember && (
            <Link href={membershipDetailsHref} className={styles.activeMembershipBadge}
              aria-label="View active membership details" title="Active membership">
              <BadgeCheck className={styles.membershipIcon} size={20} aria-hidden="true" />
            </Link>
          )}
        </div>
        {(email || membershipLabel) && (
          <div className={styles.accountLine}>
            {email && <p className={styles.accountEmail}>{email}</p>}
            {membershipLabel && (
              <Link href={membershipHref} className={styles.membershipLink}>
                {canJoin && <BadgeCheck className={styles.membershipIcon} size={15} aria-hidden="true" />}
                {membershipLabel}
              </Link>
            )}
          </div>
        )}
        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
        {joinedAt && !Number.isNaN(joinedAt.getTime()) && (
          <div className={styles.joined}>
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={joined}>Joined {joinedDate.format(joinedAt)}</time>
          </div>
        )}
        <div className={styles.identityMeta}>
          {profile.skill_level && <span className={styles.identityBadge}>{playerSkills[profile.skill_level]}</span>}
          {profile.playing_hand && <span className={styles.identityBadge}>{playerHands[profile.playing_hand]}</span>}
          {hasChampionships && <a href="#player-achievements" className={styles.championshipBadge}>
            <Trophy size={14} aria-hidden="true" /> Session champion
          </a>}
        </div>
      </div>
    </div>
  );
}
