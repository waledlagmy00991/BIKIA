import Placeholder from '@bikia/ui/Placeholder';
import styles from './Skeletons.module.css';

export function CardsSkeleton({ count = 3 }) {
  return (
    <div className={styles.cards} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={styles.panelCard}>
          <Placeholder className={styles.panelTitle} />
          <Placeholder className={styles.panelLine} />
          <Placeholder className={styles.panelLineShort} />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 6 }) {
  return (
    <div className={styles.list} aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={styles.listRow}>
          <Placeholder className={styles.listAvatar} />
          <div className={styles.listBody}>
            <Placeholder className={styles.listLine} />
            <Placeholder className={`${styles.listLine} ${styles.listLineShort}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChatSkeleton({ bubbles = 5 }) {
  return (
    <div className={styles.chat} aria-hidden="true">
      <div className={styles.chatHead}>
        <Placeholder className={styles.chatHeadAvatar} />
        <div className={styles.chatHeadBody}>
          <Placeholder className={styles.chatHeadTitle} />
          <Placeholder className={styles.chatHeadSub} />
        </div>
      </div>
      <div className={styles.chatBody}>
        {Array.from({ length: bubbles }).map((_, i) => (
          <Placeholder
            key={i}
            className={`${styles.chatBubble} ${i % 2 ? styles.chatBubbleEnd : ''}`}
          />
        ))}
      </div>
      <div className={styles.chatComposer}>
        <Placeholder className={styles.chatInput} />
        <Placeholder className={styles.chatSend} />
      </div>
    </div>
  );
}

export function MiniChatSkeleton() {
  return (
    <div className={styles.miniChat} aria-hidden="true">
      <Placeholder className={`${styles.miniBubble} ${styles.miniBubbleStart}`} />
      <Placeholder className={`${styles.miniBubble} ${styles.miniBubbleEnd}`} />
      <Placeholder className={`${styles.miniBubble} ${styles.miniBubbleStart}`} />
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className={styles.profile} aria-hidden="true">
      <div className={styles.profileHead}>
        <Placeholder className={styles.profileAvatar} />
        <div className={styles.profileHeadBody}>
          <Placeholder className={styles.profileName} />
          <Placeholder className={styles.profileSub} />
        </div>
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={styles.profileRow}>
          <Placeholder className={styles.profileLabel} />
          <Placeholder className={styles.profileValue} />
        </div>
      ))}
    </div>
  );
}

export function FormSkeleton({ fields = 5 }) {
  return (
    <div className={styles.form} aria-hidden="true">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className={styles.formField}>
          <Placeholder className={styles.formLabel} />
          <Placeholder className={styles.formInput} />
        </div>
      ))}
      <Placeholder className={styles.formButton} />
    </div>
  );
}
