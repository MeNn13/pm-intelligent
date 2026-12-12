const paths = {
  issue: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm0 8.5h.01",
  "issue-closed": "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8.5 12l2.2 2.2 4.8-4.8",
  "merge-request":
    "M7 8v8m0-14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm10 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 0v-4a6 6 0 0 0-6-6h-.5m3-3-3 3 3 3",
  repository: "M5 5a2 2 0 0 1 2-2h12v17H7a2 2 0 0 1-2-2V5Zm0 13a2 2 0 0 1 2-2h12M9 7h6m-6 3h4",
  branch:
    "M7 8v8m0-14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm10-13a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 6c0 4-4 6-10 6",
  commit: "M2 12h5m10 0h5m-10-5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
  tag: "M3 4v7l9 9 8-8-9-8H3Zm4 4h.01",
};

export function GitIcon({ kind = "issue", state, className = "" }) {
  const icon = kind === "issue" && state === "closed" ? "issue-closed" : kind;
  return (
    <svg
      className={`git-icon ${className}`}
      data-git-icon={icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[icon]} />
    </svg>
  );
}

export function GitProviderIcon({ provider }) {
  if (provider === "GitHub") {
    // github.com/primer/octicons/blob/main/icons/mark-github-16.svg
    return (
      <svg
        className="git-icon provider-icon"
        data-provider={provider}
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
      </svg>
    );
  }
  if (provider === "GitLab") {
    // gitlab.com/gitlab-org/gitlab/-/blob/master/app/assets/images/logo.svg
    return (
      <svg
        className="git-icon provider-icon"
        data-provider={provider}
        viewBox="0 0 50 48"
        aria-hidden="true"
      >
        <path
          fill="#E24329"
          d="m49.014 19-.067-.18-6.784-17.696a1.792 1.792 0 0 0-3.389.182l-4.579 14.02H15.651l-4.58-14.02a1.795 1.795 0 0 0-3.388-.182l-6.78 17.7-.071.175A12.595 12.595 0 0 0 5.01 33.556l.026.02.057.044 10.32 7.734 5.12 3.87 3.11 2.351a2.102 2.102 0 0 0 2.535 0l3.11-2.352 5.12-3.869 10.394-7.779.029-.022a12.595 12.595 0 0 0 4.182-14.554Z"
        />
        <path
          fill="#FC6D26"
          d="m49.014 19-.067-.18a22.88 22.88 0 0 0-9.12 4.103L24.931 34.187l9.485 7.167 10.393-7.779.03-.022a12.595 12.595 0 0 0 4.175-14.554ZM10.019 22.923a22.86 22.86 0 0 0-9.117-4.1L.832 19A12.595 12.595 0 0 0 5.01 33.556l.026.02.057.044 10.32 7.734 9.491-7.167L10.02 22.923Z"
        />
        <path
          fill="#FCA326"
          d="m15.414 41.354 5.12 3.87 3.11 2.351a2.102 2.102 0 0 0 2.535 0l3.11-2.352 5.12-3.869-9.484-7.167-9.51 7.167Z"
        />
      </svg>
    );
  }
  return <GitIcon kind="repository" />;
}
