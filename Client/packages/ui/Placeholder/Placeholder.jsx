import styles from './Placeholder.module.css';

export default function Placeholder({ className = '' }) {
  return <span aria-hidden className={`${styles.sk} ${className}`} />;
}
