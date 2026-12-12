const paths = {
  brand:
    "M7 6h10M5 8v8m2-10a2 2 0 1 0-4 0 2 2 0 1 0 4 0Zm14 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0ZM7 18a2 2 0 1 0-4 0 2 2 0 1 0 4 0Zm2 0h3a7 7 0 0 0 7-7v-1",
  allIssues: "M5 5h14v14H5zM8 9h8m-8 3h8m-8 3h5",
  sidebar: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm4 0v14",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  moon: "M20.7 14a8.8 8.8 0 0 1-10.7-10.7A8.8 8.8 0 1 0 20.7 14Z",
  edit: "m14 6 4 4M5 19l4.5-1 9.7-9.7a2.8 2.8 0 0 0-4-4L5.5 14Z",
  projects: "M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
  sprint:
    "M6 4v4m12-4v4M3 10h18M6 6h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm3 9 2 2 4-4",
  settings: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4",
  chat: "M12 2v3M5 8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-4l-4 3v-3a3 3 0 0 1-3-3Zm-3 3v4m20-4v4M9 13h.1m5.9 0h.1",
  demo: "m4 20 9-9m-7 5 2 2m4-10 .7-2.3L15 5l-2.3-.7L12 2l-.7 2.3L9 5l2.3.7Zm7 7 .7-2.3L22 12l-2.3-.7L19 9l-.7 2.3L16 12l2.3.7Z",
  back: "m14 6-6 6 6 6",
  forward: "m10 6 6 6-6 6",
  plus: "M12 5v14M5 12h14",
  close: "m7 7 10 10M17 7 7 17",
  expand: "M14 4h6v6M20 4l-6 6M10 20H4v-6m0 6 6-6",
  collapse: "M20 4l-6 6m6 0h-6V4M4 20l6-6m-6 0h6v6",
  send: "M12 19V5m-6 6 6-6 6 6",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18",
  search: "M20 20l-4.5-4.5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  person: "M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2M16 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
};

export function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
