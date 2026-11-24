import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { JimiClient } from '../common/clients/jimi.client';
import { JimiController } from './jimi.controller';

@Global()
@Module({
    imports: [HttpModule],
    providers: [JimiClient],
    controllers: [JimiController],
    exports: [JimiClient],
})
export class JimiModule { }
