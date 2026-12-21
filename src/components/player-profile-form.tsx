"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type ComponentProps, type FormEvent } from "react";
import { Camera, Pencil, Plus, Trash2 } from "lucide-react";
import { savePlayerProfile } from "@/app/profile/actions";
import { playerHands, playerNameMaxLength, playerPhotoSettings, playerSkills, type PlayerProfile } from "@/lib/player";
import { encodePhotoDraft, type PhotoDraft } from "@/lib/player-photo";
import { PlayerCoverCrop } from "./player-cover-crop";
import { PlayerIdentity } from "./player-identity";
import { useToast } from "./toast";
import app from "./player-app.module.css";
import styles from "./player.module.css";

type PhotoKind = keyof typeof playerPhotoSettings;

async function prepareAvatar(file: File): Promise<PhotoDraft | null> {
  const { width, height, maxUploadBytes } = playerPhotoSettings.avatar;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    context.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2,
      cropWidth, cropHeight, 0, 0, width, height);
    return await encodePhotoDraft(canvas, maxUploadBytes);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PlayerProfileForm({ name, email, joined, membership, profile, available, coverAvailable, hasChampionships }: {
  name?: string;
  email: string | undefined;
  joined: string;
  membership: ComponentProps<typeof PlayerIdentity>["membership"];
  profile: PlayerProfile;
  available: boolean;
  coverAvailable: boolean;
  hasChampionships?: boolean;
}) {
  const showToast = useToast();
  const editButton = useRef<HTMLButtonElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Partial<Record<PhotoKind, PhotoDraft | null>>>({});
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [preparingPhoto, startPreparingPhoto] = useTransition();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setReady(true);
    const syncHash = () => {
      if (window.location.hash === "#edit-player-profile") setEditing(true);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);
  const busy = !ready || pending || preparingPhoto;
  const disabled = busy || !available;
  const avatar = photos.avatar === null ? null : photos.avatar?.preview ?? profile.avatar_data;
  const removingCover = photos.cover === null;
  const cover = removingCover ? null : photos.cover?.preview ?? profile.cover_data;

  function choosePhoto(event: ChangeEvent<HTMLInputElement>, kind: PhotoKind) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || disabled) return;
    if (kind === "cover") {
      setCoverFile(file);
      return;
    }
    startPreparingPhoto(async () => {
      const nextPhoto = await prepareAvatar(file);
      if (!nextPhoto) {
        showToast("We couldn’t open that photo. Try a JPEG, PNG, or WebP image.", "error");
        return;
      }
      setPhotos((current) => ({ ...current, avatar: nextPhoto }));
    });
  }

  function updatePhotoChange(kind: PhotoKind, value: null | undefined) {
    setPhotos((current) => ({ ...current, [kind]: value }));
  }

  function closeEditor() {
    setPhotos({});
    setEditing(false);
    if (window.location.hash === "#edit-player-profile") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    window.requestAnimationFrame(() => editButton.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || coverFile) return;
    const fields = new FormData(event.currentTarget);
    if (photos.avatar) fields.set("photo", photos.avatar.blob, "profile-photo");
    if (photos.cover) fields.set("coverPhoto", photos.cover.blob, "cover-photo");
    if (removingCover) fields.set("removeCoverPhoto", "true");
    startTransition(async () => {
      try {
        const result = await savePlayerProfile(fields);
        if (result.error) {
          showToast(result.error, "error");
          return;
        }
        closeEditor();
        showToast("Profile saved.");
      } catch {
        showToast("We couldn’t save your profile. Please try again.", "error");
      }
    });
  }

  return (
    <form className={styles.profileEditor} id="edit-player-profile" method="post" onSubmit={submit} onReset={closeEditor}>
      <header className={app.header}>
        <h1>Profile</h1>
        <button ref={editButton} type="button" className={app.action} aria-expanded={editing}
          aria-controls="player-profile-details" disabled={!ready || !available || busy}
          onClick={() => editing ? closeEditor() : setEditing(true)}>
          {!editing && <Pencil size={16} aria-hidden="true" />}{editing ? "Cancel editing" : "Edit profile"}
        </button>
      </header>
      <PlayerIdentity name={name} email={email} joined={joined} membership={membership} hasChampionships={hasChampionships}
        heading="h2" profile={{ ...profile, avatar_data: avatar, cover_data: cover }}
        coverAction={editing && coverAvailable && (
          <div className={styles.coverActions}>
            <button type="button" className={styles.coverEdit} disabled={disabled}
              aria-label={cover ? "Change cover photo" : "Add cover photo"}
              onClick={() => coverInput.current?.click()}>
              <Camera size={24} aria-hidden="true" />
              <Plus className={styles.coverEditPlus} size={12} aria-hidden="true" />
            </button>
            {(cover || removingCover) && (
              <button type="button" className={styles.coverRemove} disabled={disabled}
                aria-label={removingCover ? "Undo cover removal" : "Remove cover photo"}
                title={removingCover ? "Undo cover removal" : "Remove cover photo"}
                onClick={() => updatePhotoChange("cover", removingCover || !profile.cover_data ? undefined : null)}>
                {removingCover ? "Undo" : <Trash2 size={19} aria-hidden="true" />}
              </button>
            )}
          </div>
        )}
        avatarControl={editing && available && (
          <button type="button" className={styles.avatarButton} disabled={disabled}
            aria-label={avatar ? "Change profile photo" : "Add profile photo"}
            onClick={() => photoInput.current?.click()}>
            <span aria-hidden="true">{avatar ? <Pencil size={14} /> : <Plus size={17} />}</span>
          </button>
        )} />
      {!available && <p className="error-message" role="alert">Your player profile couldn’t load. Refresh to try again.</p>}
      <section className={`${app.card} ${styles.profileDetails}`} id="player-profile-details"
        aria-labelledby="edit-player-profile-heading" hidden={!editing || !available}>
        {editing && available && <>
          <h2 id="edit-player-profile-heading">Player details</h2>
          <div className={styles.editor}>
            <input ref={photoInput} name="photo" type="file" accept="image/*" hidden
              disabled={disabled} onChange={(event) => choosePhoto(event, "avatar")} />
            {coverAvailable && (
              <input ref={coverInput} name="coverPhoto" type="file" accept="image/*" hidden
                disabled={disabled} onChange={(event) => choosePhoto(event, "cover")} />
            )}
            {(photos.avatar || photos.cover || removingCover) && <div className={styles.photoStatus}>
              <p role="status">
                {removingCover
                  ? "Save your profile to remove the cover photo."
                  : `Save your profile to apply ${photos.avatar && photos.cover ? "both photos" : photos.cover ? "the cover photo" : "the photo"}.`}
              </p>
              {photos.avatar && <button type="button" className="button button-small" disabled={disabled}
                onClick={() => updatePhotoChange("avatar", undefined)}>Discard photo change</button>}
              {photos.cover && <button type="button" className="button button-small" disabled={disabled}
                onClick={() => updatePhotoChange("cover", undefined)}>Discard cover change</button>}
            </div>}
            <fieldset disabled={disabled}>
              {profile.avatar_data && !photos.avatar && <label className={styles.removePhoto}>
                <input type="checkbox" name="removePhoto" value="true" checked={photos.avatar === null}
                  onChange={(event) => updatePhotoChange("avatar", event.target.checked ? null : undefined)} /> Remove profile photo
              </label>}
              <label className="field">
                <span>Name</span>
                <input name="nickname" defaultValue={profile.nickname || name || ""} maxLength={playerNameMaxLength} autoComplete="name" required />
              </label>
              <label className="field">
                <span>Bio</span><textarea name="bio" defaultValue={profile.bio} maxLength={120} rows={2} />
              </label>
              <div className={styles.profileFields}>
                <label className="field">
                  <span>Skill level</span>
                  <select name="skill_level" defaultValue={profile.skill_level ?? ""}>
                    <option value="">Select a level</option>
                    {Object.entries(playerSkills).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Playing hand</span>
                  <select name="playing_hand" defaultValue={profile.playing_hand ?? ""}>
                    <option value="">Select a hand</option>
                    {Object.entries(playerHands).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
              </div>
            </fieldset>
          </div>
          <div className={styles.editorActions}>
            <button type="submit" className="button button-dark button-small" disabled={disabled}>
              {pending ? "Saving…" : "Save profile"}
            </button>
            <button type="reset" className="button button-outline button-small" disabled={busy}>Cancel</button>
          </div>
        </>}
      </section>
      {coverFile && <PlayerCoverCrop file={coverFile} onCancel={() => setCoverFile(null)}
        onApply={(nextCover) => {
          setPhotos((current) => ({ ...current, cover: nextCover }));
          setCoverFile(null);
        }} />}
    </form>
  );
}
