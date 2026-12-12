import { Progress } from "glisse";

export function OnboardingProgress({ title, steps, currentStep }) {
  return (
    <div className="onboarding-progress">
      <p>
        {title} · Шаг {currentStep + 1} из {steps.length}
      </p>
      <Progress value={currentStep} max={steps.length} aria-label="Пройденные этапы" />
      <ol className="onboarding-steps">
        {steps.map(({ label }, index) => (
          <li
            key={label}
            aria-current={index === currentStep ? "step" : undefined}
            data-completed={index < currentStep || undefined}
          >
            <span aria-hidden="true">{index < currentStep ? "✓" : index + 1}</span> {label}
          </li>
        ))}
      </ol>
    </div>
  );
}
