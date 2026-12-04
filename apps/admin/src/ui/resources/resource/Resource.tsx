import type { FormEventHandler, Ref } from "react";
import Link from "next/link";
import type { FieldErrors } from "@/types/form";
import type { FormMode, FormModel, ReferenceOptions } from "@/types/resource";
import Notice, { ErrorSummary } from "@/ui/form/Notice";
import EraFields from "@/ui/resources/resource/fields/EraFields";
import PersonFields from "@/ui/resources/resource/fields/PersonFields";
import BattleFields from "@/ui/resources/resource/fields/BattleFields";
import ReignFields from "@/ui/resources/resource/fields/ReignFields";
import DynastyFields from "@/ui/resources/resource/fields/DynastyFields";
import CityFields from "@/ui/resources/resource/fields/CityFields";
import PlaceFields from "@/ui/resources/resource/fields/PlaceFields";
import controls from "@/ui/form/controls.module.css";
import styles from "@/ui/resources/resource/Resource.module.css";

type FieldsProps = { model: FormModel; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

function Fields({ model, options, errors, mode }: FieldsProps) {
  switch (model.resource) {
    case "eras":
      return <EraFields entity={model.entity} options={options} errors={errors} mode={mode} />;
    case "people":
      return <PersonFields entity={model.entity} options={options} errors={errors} mode={mode} />;
    case "battles":
      return <BattleFields entity={model.entity} options={options} errors={errors} mode={mode} />;
    case "reigns":
      return <ReignFields entity={model.entity} options={options} errors={errors} mode={mode} />;
    case "dynasties":
      return <DynastyFields entity={model.entity} options={options} errors={errors} mode={mode} />;
    case "cities":
      return <CityFields entity={model.entity} errors={errors} mode={mode} />;
    case "places":
      return <PlaceFields entity={model.entity} errors={errors} mode={mode} />;
  }
}

export type ResourceFormProps = {
  model: FormModel;
  options: ReferenceOptions;
  mode: FormMode;
  singular: string;
  listHref: string;
  errors: FieldErrors;
  errorMessage: string | null;
  success: { message: string; at: string | null } | null;
  publicUrl: string | null;
  pending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  summaryRef: Ref<HTMLDivElement>;
};

function SuccessNotice({ success, publicUrl }: { success: { message: string; at: string | null }; publicUrl: string | null }) {
  return (
    <Notice
      tone="success"
      title={success.message}
      actions={
        publicUrl ? (
          <a className={`${controls.button}`} href={publicUrl} target="_blank" rel="noreferrer">
            View on site <span aria-hidden="true">↗</span>
            <span className="visually-hidden">(opens in a new tab)</span>
          </a>
        ) : null
      }
    >
      {success.at ? <span>at {success.at}. The public site refreshes within a minute.</span> : <span>The public site refreshes within a minute.</span>}
    </Notice>
  );
}

export default function Resource(props: ResourceFormProps) {
  const { model, options, mode, singular, listHref, errors, errorMessage, success, publicUrl, pending, onSubmit, summaryRef } = props;

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate aria-busy={pending}>
      {errorMessage ? <ErrorSummary message={errorMessage} errors={errors} summaryRef={summaryRef} /> : null}
      {success && !errorMessage ? <SuccessNotice success={success} publicUrl={publicUrl} /> : null}

      <Fields model={model} options={options} errors={errors} mode={mode} />

      <div className={styles.actions}>
        <button type="submit" className={`${controls.button} ${controls.primary}`} disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? `Create ${singular}` : "Save changes"}
        </button>
        <Link href={listHref} className={`${controls.button} ${controls.ghost}`}>
          Back to list
        </Link>
        <span className={styles.pending} aria-live="polite">
          {pending ? "Saving…" : ""}
        </span>
      </div>
    </form>
  );
}

function SkeletonSection({ fields }: { fields: number }) {
  return (
    <div className={styles.section}>
      <span className={`${styles.skeleton} ${styles.skeletonTitle}`} />
      <div className={controls.grid}>
        {Array.from({ length: fields }, (_, index) => (
          <span key={index} className={`${styles.skeleton} ${styles.skeletonField}`} />
        ))}
      </div>
    </div>
  );
}

Resource.Loading = function ResourceLoading() {
  return (
    <div className={styles.form} aria-busy="true" aria-label="Loading form">
      <SkeletonSection fields={6} />
      <SkeletonSection fields={3} />
    </div>
  );
};

Resource.Error = function ResourceError({ message, retryHref, listHref }: { message: string; retryHref: string; listHref: string }) {
  return (
    <Notice
      tone="error"
      title="Couldn't load this record."
      actions={
        <>
          <a href={retryHref} className={controls.button}>
            Try again
          </a>
          <Link href={listHref} className={`${controls.button} ${controls.ghost}`}>
            Back to list
          </Link>
        </>
      }
    >
      {message}
    </Notice>
  );
};
