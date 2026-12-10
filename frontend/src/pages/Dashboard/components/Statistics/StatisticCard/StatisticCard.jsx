import { Link } from "react-router-dom";

import "./StatisticCard.css";

/*
 * =========================================
 * Statistic Card
 * =========================================
 */

function WarningMessage({ children }) {
  return (
    <span style={{
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      color: "#c66a08",
      fontWeight: 600,
      lineHeight: 1.4
    }}>
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
      <span>{children}</span>
    </span>
  );
}

function isWarningMessage(value) {
  return typeof value === "string" &&
    /unavailable|could not be verified|retry required/i.test(value);
}
function StatisticCard({
  label = "",
  value = 0,
  icon = "•",
  description = "",
  status = "",
  href = "",
  tone = "default",
  isLoading = false,
}) {
  const className = [
    "statistic-card",
    `statistic-card--${tone}`,
    href ? "statistic-card--interactive" : "",
    isLoading ? "statistic-card--loading" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      <div className="statistic-card-icon" aria-hidden="true">
        {isLoading ? <span /> : icon}
      </div>

      <div className="statistic-card-content">
        <span className="statistic-card-label">{label}</span>

        <strong className="statistic-card-value">
          {isLoading ? "—" : value}
        </strong>

        {description && (
          <small className="statistic-card-description">
            {isWarningMessage(description)
              ? <WarningMessage>{description}</WarningMessage>
              : description}
          </small>
        )}
      </div>

      <div className="statistic-card-aside">
        {status && (
          <span className="statistic-card-status">
            {isWarningMessage(status)
              ? <WarningMessage>{status}</WarningMessage>
              : status}
          </span>
        )}

        {href && (
          <span className="statistic-card-arrow" aria-hidden="true">
            →
          </span>
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        to={href}
        className={className}
        aria-label={`View ${label}: ${value}`}
      >
        {content}
      </Link>
    );
  }

  return <article className={className}>{content}</article>;
}

export default StatisticCard;
