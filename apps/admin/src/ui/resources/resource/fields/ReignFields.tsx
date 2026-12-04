import { PERIOD_TONES, type Reign } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode, ReferenceOptions } from "@/types/resource";
import Repeater from "@/components/repeater/Repeater";
import { enumOptions } from "@/services/resources/labels";
import { NumberField, SelectField, StaticField, TextArea, TextField } from "@/ui/form/Field";
import { Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrText } from "@/ui/resources/resource/fields/Serbian";

type ReignFieldsProps = { entity: Reign | null; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

const TONE_OPTIONS = enumOptions(PERIOD_TONES);

export default function ReignFields({ entity, options, errors, mode }: ReignFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <Section title="Basics">
        {mode === "update" && entity ? <StaticField label="Id" value={entity.id} hint="Assigned by the server." /> : null}
        <NumberField name="sort" label="Sort" step="integer" defaultValue={entity?.sort} error={errors.sort} hint="Unique position on the timeline" />
        <SelectField name="eraId" label="Era" options={options.eras} defaultValue={entity?.eraId} error={errors.eraId} />
        <SelectField name="rulerId" label="Ruler" options={options.people} emptyLabel="No ruler (use a title)" defaultValue={entity?.rulerId} error={errors.rulerId} optional />
        <NumberField name="startYear" label="Start year" step="integer" defaultValue={entity?.startYear} error={errors.startYear} />
        <NumberField name="endYear" label="End year" step="integer" defaultValue={entity?.endYear} error={errors.endYear} />
        <SelectField name="tone" label="Period tone" options={TONE_OPTIONS} defaultValue={entity?.tone} error={errors.tone} />
      </Section>

      <Section title="Display">
        <TextField name="title" label="Title" defaultValue={entity?.title} error={errors.title} optional hint="Required when there is no ruler, e.g. Ottoman rule" />
        <TextField name="label" label="Years label" defaultValue={entity?.label} error={errors.label} optional hint="Overrides the years shown, e.g. 1196–1202" />
        <TextField name="note" label="Note" defaultValue={entity?.note} error={errors.note} optional wide />
        <TextArea name="text" label="Text" defaultValue={entity?.text} error={errors.text} optional rows={4} />
        <Repeater<string>
          name="figures"
          legend="Key figures"
          itemLabel="figure"
          items={entity?.figures ?? []}
          error={errors.figures}
          renderRow={(item, row) => <SelectField name={row} label="Person" options={options.people} defaultValue={item} error={errors[row]} wide />}
        />
      </Section>

      <SerbianSection>
        <SrText field="title" label="Title" value={sr?.title} errors={errors} />
        <SrText field="label" label="Years label" value={sr?.label} errors={errors} />
        <SrText field="note" label="Note" value={sr?.note} errors={errors} wide />
        <SrArea field="text" label="Text" value={sr?.text} errors={errors} rows={4} />
      </SerbianSection>
    </>
  );
}
