import { plainToInstance, Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

/**
 * Variables de entorno requeridas por la aplicación.
 * Si alguna falta o es inválida, la aplicación no arranca.
 */
export class EnvironmentVariables {
  @IsDefined()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @IsString()
  @IsNotEmpty()
  SQL_SERVER_HOST!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  SQL_SERVER_PORT: number = 1433;

  @IsString()
  @IsNotEmpty()
  SQL_SERVER_DATABASE!: string;

  @IsString()
  @IsNotEmpty()
  SQL_SERVER_USER!: string;

  @IsString()
  @IsNotEmpty()
  SQL_SERVER_PASSWORD!: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  SQL_SERVER_TRUST_SERVER_CERTIFICATE: string = 'true';

  @IsString()
  @IsNotEmpty()
  REDIS_URL!: string;

  @IsString()
  @IsNotEmpty()
  ENTRA_TENANT_ID!: string;

  @IsString()
  @IsNotEmpty()
  ENTRA_CLIENT_ID!: string;

  @IsString()
  @IsNotEmpty()
  ZONA_HORARIA: string = 'America/Lima';
}

/**
 * Valida la configuración y lanza un error que indica cada variable inválida.
 */
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config);
  const errores = validateSync(validated, { skipMissingProperties: false });

  if (errores.length > 0) {
    const detalle = errores
      .map((error) => {
        const motivos = Object.values(error.constraints ?? {}).join(', ');
        return `${error.property} (${motivos})`;
      })
      .join('; ');
    throw new Error(`Configuración inválida de entorno: ${detalle}`);
  }

  return validated;
}
