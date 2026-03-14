import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { EventEntity } from '../events/event.entity';

@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text', name: 'name' })
  name!: string;

  @Column({ type: 'text', name: 'email', unique: true })
  email!: string;

  @Column({ type: 'text', name: 'password', select: false })
  password!: string;

  @OneToMany(() => EventEntity, (event) => event.owner)
  events!: EventEntity[];
}
