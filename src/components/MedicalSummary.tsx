import { createPortal } from "react-dom";
import { describeAge, GENDER_LABEL, type Person } from "../lib/family";
import { describeEntry, describeLife, sortHistory } from "./PersonPanel";

/** One page for a doctor. It only shows on paper, see `.print-only` in index.css. */
export default function MedicalSummary({ person }: { person: Person }) {
  const history = sortHistory(person.history);
  const ongoing = history.filter((entry) => entry.ongoing);
  const past = history.filter((entry) => !entry.ongoing);
  const list = (title: string, entries: typeof history) =>
    !!entries.length && (
      <>
        <h2>{title}</h2>
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <strong>{entry.title}</strong>
              <br />
              {describeEntry(entry)}
              {entry.notes && <p>{entry.notes}</p>}
            </li>
          ))}
        </ul>
      </>
    );

  return createPortal(
    <article className="print-only">
      <h1>{person.name}</h1>
      <p>
        {[person.gender !== "unset" && GENDER_LABEL[person.gender], describeAge(person)]
          .filter(Boolean)
          .join(", ")}
        <br />
        {describeLife(person)}
      </p>
      <p>
        Blood type: <strong>{person.bloodType || "not recorded"}</strong>
        <br />
        Allergies: <strong>{person.allergies || "not recorded"}</strong>
      </p>
      {list("Ongoing", ongoing)}
      {list("Medical history", past)}
      <p>Printed on {new Date().toLocaleDateString(undefined, { dateStyle: "long" })}</p>
    </article>,
    document.body,
  );
}
