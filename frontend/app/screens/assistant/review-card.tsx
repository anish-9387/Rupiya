import { useState } from "react";
import { Check, Turtle, Volume2 } from "lucide-react";
import {
  labels,
  methods,
  type Answer,
  type AnswerView,
  type Customer,
  type Proposal,
  type Question,
  type Review,
} from "../../../../shared/contracts";
import { parseMoney, rupees } from "../../../../shared/money";
import { longDay } from "../../../../shared/time";
import { balanceLabel } from "../../lib/describe";

const SOURCE_NOTE: Record<Proposal["source"], string> = {
  parser: "Read from your words by Rupiya’s built-in phrase rules, not by an AI model.",
  ai: "Read from your words by an AI model (Anthropic Claude), which can make mistakes. Check every name and amount.",
  manual: "Entered by hand.",
};

type Handlers = {
  onConfirm: (proposal: Proposal) => void;
  onReplay: (pace: "normal" | "slow") => void;
  onChoose: (customer: string) => void;
  onAnswer: (answer: Answer) => void;
  onOpen: (view: AnswerView, customer?: string) => void;
};

/** What came back from the server for the current transcript. */
export function ReviewCard({
  review,
  customers,
  ...on
}: { review: Review; customers: Customer[] } & Handlers) {
  return (
    <div className="review">
      {"proposal" in review ? (
        <ProposalCard
          proposal={review.proposal}
          customer={customers.find((c) => c.id === review.proposal.customer)}
          {...on}
        />
      ) : "question" in review ? (
        <QuestionCard question={review} {...on} />
      ) : (
        <>
          <p className="answer">{review.answer}</p>
          <button onClick={() => on.onOpen(review.view, review.customer)}>
            Open details
          </button>
        </>
      )}
    </div>
  );
}

function ProposalCard({
  proposal,
  customer,
  onConfirm,
  onReplay,
}: { proposal: Proposal; customer?: Customer } & Handlers) {
  return (
    <>
      <h3>Check before saving</h3>
      {customer && (
        <p className="who">
          {customer.name} <small>{customer.detail}</small>
        </p>
      )}
      <ul className="entries">
        {proposal.entries.map((entry, i) => (
          <li key={i}>
            <span>
              {labels[entry.kind]}
              <small>{entry.method?.toUpperCase() ?? "Udhaar"}</small>
            </span>
            <strong>{rupees(entry.paise)}</strong>
          </li>
        ))}
        {proposal.before !== null && proposal.after !== null && (
          <li className="closing">
            <span>
              New {balanceLabel(proposal.after).toLowerCase()}
              <small>
                Was {balanceLabel(proposal.before).toLowerCase()}{" "}
                {rupees(Math.abs(proposal.before))}
              </small>
            </span>
            <strong>{rupees(Math.abs(proposal.after))}</strong>
          </li>
        )}
      </ul>
      {proposal.date && <p>Dated {longDay(proposal.date)}, not today.</p>}
      <small>{SOURCE_NOTE[proposal.source]} Nothing is saved until you confirm.</small>
      <div className="actions">
        <button onClick={() => onConfirm(proposal)}>
          <Check />
          Confirm and save
        </button>
        <button className="light" onClick={() => onReplay("normal")}>
          <Volume2 />
          Replay
        </button>
        <button className="light" onClick={() => onReplay("slow")}>
          <Turtle />
          Replay slowly
        </button>
      </div>
    </>
  );
}

function QuestionCard({
  question,
  onChoose,
  onAnswer,
}: { question: Question } & Handlers) {
  const { ask, choices, understood } = question;
  return (
    <>
      <h3>{question.question}</h3>
      {understood && <small>Understood so far: {understood}</small>}
      {ask?.field === "amount" && (
        <AmountAnswer
          onAnswer={(value) => onAnswer({ ...ask, value })}
        />
      )}
      {ask?.field === "method" && (
        <div className="actions">
          {methods.map((method) => (
            <button
              className="light"
              key={method}
              onClick={() => onAnswer({ ...ask, value: method })}
            >
              {method === "upi" ? "UPI" : "Cash"}
            </button>
          ))}
        </div>
      )}
      {choices && (
        <div className="actions">
          {choices.map((c) => (
            <button className="light" key={c.id} onClick={() => onChoose(c.id)}>
              {c.name} · {c.detail}
            </button>
          ))}
        </div>
      )}
      {!ask && !choices && (
        <small>Speak again, edit the words above, or use manual entry.</small>
      )}
    </>
  );
}

function AmountAnswer({ onAnswer }: { onAnswer: (value: string) => void }) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");
  function submit() {
    try {
      parseMoney(value.trim());
      onAnswer(value.trim());
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label>
        Rupees
        <input
          value={value}
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          onChange={(e) => {
            setValue(e.target.value);
            setProblem("");
          }}
        />
      </label>
      <button type="submit" disabled={!value.trim()}>
        Continue
      </button>
      {problem && <p role="alert">{problem}</p>}
    </form>
  );
}
