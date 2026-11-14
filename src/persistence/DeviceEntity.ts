import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn
} from 'typeorm';

@Entity('credenciales')
export class CredencialEntidad {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tipoAuth: string;

  @Column({ type: 'text' })
  credencialesCifradas: string; // JSON serializado o hash/cifrado

  @UpdateDateColumn()
  actualizadoEn: Date;
}

@Entity('dispositivos')
export class DispositivoEntidad {
  @PrimaryColumn('varchar', { length: 64 })
  id: string;

  @Column({ type: 'varchar', length: 100 })
  nombre: string;

  @Column({ type: 'varchar', length: 50 })
  tipo: string;

  @Column({ type: 'varchar', length: 80 })
  fabricante: string;

  @Column({ type: 'varchar', length: 30 })
  protocolo: string;

  @Column({ type: 'varchar', length: 150 })
  direccionRed: string;

  @Column({ type: 'boolean', default: false })
  activo: boolean;

  @Column({ type: 'timestamp', nullable: true })
  ultimoAcceso?: Date;

  @Column({ type: 'text', nullable: true })
  metadataJson?: string;

  @OneToOne(() => CredencialEntidad, { cascade: true, eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'credencialId' })
  credencial?: CredencialEntidad;

  @CreateDateColumn()
  creadoEn: Date;

  @UpdateDateColumn()
  actualizadoEn: Date;
}
