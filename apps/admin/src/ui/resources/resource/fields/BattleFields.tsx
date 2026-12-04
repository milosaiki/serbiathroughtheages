import { BATTLE_TONES, type Battle } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode, ReferenceOptions } from "@/types/resource";
import Repeater from "@/components/repeater/Repeater";
import { enumOptions } from "@/services/resources/labels";
import { CheckboxField, NumberField, SelectField, TextArea, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrText } from "@/ui/resources/resource/fields/Serbian";

type BattleFieldsProps = { entity: Partial<Battle> | null; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

const TONE_OPTIONS = enumOptions(BATTLE_TONES);

export default function BattleFields({ entity, options, errors, mode }: BattleFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="kosovo" />
        <TextField name="name" label="Name" defaultValue={entity?.name} error={errors.name} wide />
        <NumberField name="year" label="Year" step="integer" defaultValue={entity?.year} error={errors.year} />
        <TextField name="dateLabel" label="Date label" defaultValue={entity?.dateLabel} error={errors.dateLabel} hint="As displayed, e.g. 15 June 1389" />
        <SelectField name="eraId" label="Era" options={options.eras} defaultValue={entity?.eraId} error={errors.eraId} />
        <SelectField name="tone" label="Outcome" options={TONE_OPTIONS} defaultValue={entity?.tone} error={errors.tone} />
        <CheckboxField name="notUnderRule" label="Not under Serbian rule" defaultChecked={entity?.notUnderRule ?? false} hint="Fought while the area was outside a Serbian state" />
      </Section>

      <Section title="Place">
        <TextField name="place" label="Place" defaultValue={entity?.place} error={errors.place} wide />
        <NumberField name="lon" label="Longitude" step="decimal" defaultValue={entity?.lon} error={errors.lon} optional hint="Leave both empty if unknown" />
        <NumberField name="lat" label="Latitude" step="decimal" defaultValue={entity?.lat} error={errors.lat} optional />
      </Section>

      <Section title="Sides and outcome">
        <TextField name="serbianSide" label="Serbian side" defaultValue={entity?.serbianSide} error={errors.serbianSide} />
        <TextField name="opponent" label="Opponent" defaultValue={entity?.opponent} error={errors.opponent} />
        <TextField name="result" label="Result" defaultValue={entity?.result} error={errors.result} />
        <TextArea name="summary" label="Summary" defaultValue={entity?.summary} error={errors.summary} rows={5} />
        <Repeater<string>
          name="participants"
          legend="Participants"
          itemLabel="participant"
          items={entity?.participants ?? []}
          error={errors.participants}
          renderRow={(item, row) => <SelectField name={row} label="Person" options={options.people} defaultValue={item} error={errors[row]} wide />}
        />
      </Section>

      <SerbianSection>
        <SrText field="name" label="Name" value={sr?.name} errors={errors} wide />
        <SrText field="dateLabel" label="Date label" value={sr?.dateLabel} errors={errors} />
        <SrText field="place" label="Place" value={sr?.place} errors={errors} wide />
        <SrText field="serbianSide" label="Serbian side" value={sr?.serbianSide} errors={errors} />
        <SrText field="opponent" label="Opponent" value={sr?.opponent} errors={errors} />
        <SrText field="result" label="Result" value={sr?.result} errors={errors} />
        <SrArea field="summary" label="Summary" value={sr?.summary} errors={errors} rows={5} />
      </SerbianSection>
    </>
  );
}
