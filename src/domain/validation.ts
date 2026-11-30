import {z} from 'zod';
export const personSchema=z.object({name:z.string().trim().min(2).max(80),email:z.email().max(120)});
export const addressSchema=z.object({street:z.string().trim().min(5).max(120),city:z.string().trim().min(2).max(60),region:z.string().trim().min(2).max(60),postal:z.string().regex(/^\d{4}$/, 'Use a four-digit Philippine postal code')});
export const productSchema=z.object({
  name:z.string().trim().min(2).max(100),brand:z.string().trim().min(2).max(60),categoryId:z.uuid(),description:z.string().trim().min(10).max(1500),
  price:z.coerce.number().positive().max(999999), sale:z.coerce.number().min(0).max(999999), stock:z.coerce.number().int().min(0).max(100000),
  warranty:z.string().trim().min(3).max(160),featured:z.boolean(),
}).refine(p=>!p.sale||p.sale<p.price,{path:['sale'],message:'Sale price must be lower than regular price'});
