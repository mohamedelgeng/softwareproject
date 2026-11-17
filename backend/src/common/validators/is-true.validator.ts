import { ValidationOptions, ValidateBy } from 'class-validator';

export function IsTrue(validationOptions?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isTrue',
      validator: {
        validate: (value: unknown) => value === true,
        defaultMessage: () => 'This field must be true.',
      },
    },
    validationOptions,
  );
}
