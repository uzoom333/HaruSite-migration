import {
  Body,
  Controller,
  type DynamicModule,
  Get,
  Injectable,
  Module,
  Param,
  Put,
  Req,
  Res,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { IsInt, IsString, Matches, Max, Min } from "class-validator";
import type { Request, Response } from "express";
import { Database } from "./database";
import { Cache } from "./cache";
import { CatalogService } from "./catalog.service";
import { CartService } from "./cart.service";
import { PostalService } from "./postal.service";
import { MelhorEnvioClient } from "./melhor-envio.client";
import { ShippingService } from "./shipping.service";
import { ShipmentService } from "./shipment.service";
import {
  AdminGuard,
  MelhorEnvioController,
  ShipmentController,
  ShippingController,
} from "./shipping.controller";

/** DTO estrito: rejeita preço, campos extras, números fracionários e quantidades negativas. */
export class SetCartItemDto {
  @IsString() @Matches(/^[A-Z0-9-]{1,60}$/) sku!: string;
  @IsInt() @Min(0) @Max(99) quantity!: number;
}
@Controller()
class StoreController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly cart: CartService,
    private readonly postal: PostalService,
    private readonly db: Database,
  ) {}
  @Get("health") async health() {
    await this.db.first("SELECT 1");
    return { status: "ok", database: "connected" };
  }
  @Get("products") products() {
    return this.catalog.list();
  }
  @Get("products/:slug") product(@Param("slug") slug: string) {
    return this.catalog.bySlug(slug);
  }
  @Get("postal/:cep") address(@Param("cep") cep: string) {
    return this.postal.lookup(cep);
  }
  @Get("cart") async getCart(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.cart.read(await this.cart.session(req, res));
  }
  @Put("cart/items") async setItem(
    @Body() dto: SetCartItemDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.cart.set(
      await this.cart.session(req, res),
      dto.sku,
      dto.quantity,
    );
  }
}
export interface Drivers {
  database: Database;
  cache: Cache;
}

/**
 * Atrás do Cloudflare o socket não traz o IP do cliente: sem isto, todos os
 * visitantes dividiriam o mesmo limite. CLIENT_IP_HEADER só deve ser configurada
 * onde um proxy confiável sobrescreve o header (no Worker, cf-connecting-ip).
 */
@Injectable()
class ClientThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const header = process.env.CLIENT_IP_HEADER?.toLowerCase();
    const value = header ? req.headers?.[header] : undefined;
    return typeof value === "string" && value ? value : req.ip;
  }
}

@Module({})
export class AppModule {
  static register(drivers: Drivers): DynamicModule {
    return {
      module: AppModule,
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }])],
  controllers: [
    StoreController,
    ShippingController,
    MelhorEnvioController,
    ShipmentController,
  ],
  providers: [
    { provide: Database, useValue: drivers.database },
    { provide: Cache, useValue: drivers.cache },
    CatalogService,
    CartService,
    PostalService,
    MelhorEnvioClient,
    ShippingService,
    ShipmentService,
    AdminGuard,
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
  ],
    };
  }
}
